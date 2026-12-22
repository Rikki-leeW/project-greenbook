import sprigScene from '../../images/sprig/sprig-standing.png'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { saveSprigChat, type SprigChatTurn } from '../../services/sprigChats'
import { isImageFile, processSprigPhoto } from '../../utils/photoUtils'
import { sprigStarterGuides } from '../../utils/sprigGardenGuidance'
import { askSprigForAdvice, sprigModelAvailability } from '../../utils/sprigModel'
import { askPrivateSprig, readSprigPrivateConnection, storeSprigPrivateConnection } from '../../utils/sprigPrivateAi'
import SprigChatTranscript from './SprigChatTranscript'
import SprigPrivateAiSettings from './SprigPrivateAiSettings'
import SprigTrialAiSettings from './SprigTrialAiSettings'
import { readSprigTrialConnection, storeSprigTrialConnection } from '../../utils/sprigTrialAi'
import SprigSavedChats from './SprigSavedChats'

const examples = ['How often should I water tomatoes in a pot?', 'What is chewing holes in my broccoli?',
  'What could be causing white patches on my zucchini leaves?']
const maxPhotoBytes = 20 * 1024 * 1024

interface ChatTurn extends SprigChatTurn {
  photo?: Blob
}

export default function SprigGardenHelp({ initialQuestion, onSaveToJournal }: { initialQuestion: string; onSaveToJournal: (notes: string) => void }) {
  const [question, setQuestion] = useState(initialQuestion)
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [photo, setPhoto] = useState<{ preview: string; blob: Blob }>()
  const [photoMessage, setPhotoMessage] = useState('')
  const [preparingPhoto, setPreparingPhoto] = useState(false)
  const [progress, setProgress] = useState('')
  const [showSaved, setShowSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveNotice, setSaveNotice] = useState('')
  const [privateConnection, setPrivateConnection] = useState(readSprigPrivateConnection)
  const [trialConnection, setTrialConnection] = useState(readSprigTrialConnection)
  const connection = privateConnection ?? trialConnection
  const [replyError, setReplyError] = useState('')
  const [modelStatus, setModelStatus] = useState<{ image: boolean; status: Awaited<ReturnType<typeof sprigModelAvailability>> }>()
  const request = useRef<AbortController | null>(null)
  const photoSequence = useRef(0)
  const composer = useRef<HTMLTextAreaElement>(null)
  const latest = turns.at(-1)
  const image = Boolean(photo) || turns.some(turn => Boolean(turn.photo && turn.advice))
  const availability = modelStatus?.image === image ? modelStatus.status : undefined
  const working = latest?.status === 'working'
  const hasReply = turns.some(turn => turn.status === 'answered' || turn.status === 'guides' && turn.guides.length > 0)

  useEffect(() => {
    let current = true
    void sprigModelAvailability(image).then(status => {
      if (current) setModelStatus({ image, status })
    })
    return () => { current = false }
  }, [image])

  useEffect(() => () => {
    request.current?.abort()
    photoSequence.current += 1
  }, [])

  function stopRequest() {
    request.current?.abort()
    request.current = null
    setProgress('')
  }

  function startNewChat() {
    stopRequest()
    photoSequence.current += 1
    setPreparingPhoto(false)
    setPhotoMessage('')
    setSaveNotice('')
    setReplyError('')
    setTurns([])
    setPhoto(undefined)
    setQuestion('')
    composer.current?.focus()
  }

  async function saveChat() {
    if (!hasReply || working || saving || request.current) return
    setSaving(true)
    setSaveNotice('')
    try {
      await saveSprigChat(turns)
      setSaveNotice('Chat saved. You can reopen it from Saved chats.')
    } catch {
      setSaveNotice('Sprig couldn’t save this chat. Your conversation is still open.')
    } finally {
      setSaving(false)
    }
  }

  async function selectPhoto(file?: File) {
    if (!file) return
    const sequence = ++photoSequence.current
    setPhoto(undefined)
    setPreparingPhoto(false)
    setPhotoMessage('')
    if (!isImageFile(file) || file.size > maxPhotoBytes) {
      setPhotoMessage('Choose a photo up to 20 MB.')
      return
    }
    setPreparingPhoto(true)
    try {
      const preview = await processSprigPhoto(file, { maxWidth: 1024, maxHeight: 1024 })
      if (sequence !== photoSequence.current) return
      const bytes = Uint8Array.from(atob(preview.split(',')[1]), character => character.charCodeAt(0))
      setPhoto({ preview, blob: new Blob([bytes], { type: 'image/jpeg' }) })
    } catch {
      if (sequence === photoSequence.current) setPhotoMessage('Sprig couldn’t open this photo. Try a JPEG, PNG or a screenshot.')
    } finally {
      if (sequence === photoSequence.current) setPreparingPhoto(false)
    }
  }

  function updateTurn(id: string, update: Partial<ChatTurn>) {
    setTurns(current => current.map(turn => turn.id === id ? { ...turn, ...update } : turn))
  }

  async function getReply(conversation: ChatTurn[], turn: ChatTurn) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setProgress(connection ? 'Waiting for Gemini…' : 'Checking on-device AI…')
    setReplyError('')
    try {
      const context = conversation.map(entry => ({
        question: entry.question, advice: entry.advice, photo: entry.advice || entry.id === turn.id ? entry.photo : undefined,
      }))
      const advice = connection ? await askPrivateSprig(connection, context, controller.signal)
        : await askSprigForAdvice(context, controller.signal, message => {
          if (!controller.signal.aborted) setProgress(message)
        })
      if (!controller.signal.aborted) updateTurn(turn.id, { status: 'answered', advice, aiSource: connection ? 'private' : 'device' })
    } catch (error) {
      if (!controller.signal.aborted) {
        updateTurn(turn.id, { status: 'failed' })
        if (connection) setReplyError(error instanceof Error && !(error instanceof TypeError) ? error.message
          : 'Couldn’t reach the private AI connection. Check the address and try again.')
      }
    } finally {
      if (request.current === controller) {
        request.current = null
        setProgress('')
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = question.trim() || (photo ? (latest ? 'Here’s another photo.' : 'What could be affecting this plant?') : '')
    if (!value || preparingPhoto || saving || request.current) return
    const guides = sprigStarterGuides(value, Boolean(photo))
    const starterOnly = !connection && availability === 'unavailable'
    const turn: ChatTurn = {
      id: crypto.randomUUID(), question: value, photo: photo?.blob, preview: photo?.preview,
      status: starterOnly ? 'guides' : 'working',
      // In starter mode, a guide belongs to the message it actually matched.
      guides: starterOnly || guides.length ? guides : latest?.guides ?? [],
    }
    const conversation = [...turns, turn]
    setTurns(conversation)
    setQuestion('')
    setPhoto(undefined)
    setPhotoMessage('')
    setSaveNotice('')
    setReplyError('')
    if (turn.status === 'working') void getReply(conversation, turn)
  }

  if (showSaved) return <SprigSavedChats onClose={() => setShowSaved(false)} />

  return <section className="ask-sprig-panel ask-sprig-chat" aria-labelledby="sprig-chat-title">
    <div className="ask-sprig-chat-heading">
      <img className="ask-sprig-standing" src={sprigScene} alt="" width={1024} height={1536} />
      <h2 id="sprig-chat-title">Chat with Sprig</h2>
      <div className="ask-sprig-chat-actions">
        <button type="button" className="secondary-button" onClick={() => setShowSaved(true)}>Saved chats</button>
        {hasReply && <button type="button" className="secondary-button" onClick={() => void saveChat()} disabled={working || saving}>
          {saving ? 'Saving chat…' : 'Save chat'}</button>}
        {latest?.advice && <button type="button" className="secondary-button" onClick={() => {
          const advice = latest.advice
          if (!advice) return
          onSaveToJournal(['Ask Sprig', latest.question, advice.answer, ...advice.checks.map(check => `• ${check}`)].join('\n\n'))
        }}>Save to Garden Journal</button>}
        {latest && <button type="button" className="secondary-button" onClick={startNewChat} disabled={saving}>New chat</button>}
      </div>
    </div>
    {saveNotice && <p role="status">{saveNotice}</p>}
    {connection && <p id="sprig-private-ai-notice">Each Gemini reply sends recent messages and up to two photos from this chat to Google Gemini.</p>}
    <SprigTrialAiSettings connected={Boolean(trialConnection)} busy={working} onConnect={next => {
      storeSprigTrialConnection(next)
      setTrialConnection(next)
      setReplyError('')
    }} />
    <SprigPrivateAiSettings connection={privateConnection} busy={working} onConnect={next => {
      storeSprigPrivateConnection(next)
      setPrivateConnection(next)
      setReplyError('')
    }} />
    {latest && <>
      <SprigChatTranscript turns={turns} live />
      {working && <div className="ask-sprig-progress">
        <p role="status">{progress || 'Preparing Sprig’s answer…'}</p>
        <button type="button" className="text-button" onClick={() => {
          stopRequest()
          updateTurn(latest.id, { status: 'stopped' })
        }}>Stop</button>
      </div>}
      {replyError && <p role="alert">{replyError}</p>}
      {(latest.status === 'failed' || latest.status === 'stopped') && <button type="button" className="text-button" disabled={saving} onClick={() => {
        updateTurn(latest.id, { status: 'working' })
        void getReply(turns, latest)
      }}>{connection ? 'Retry with Gemini' : 'Retry last reply'}</button>}
    </>}
    <form className="ask-sprig-form ask-sprig-composer" onSubmit={submit}>
      <label htmlFor="sprig-help-question">{latest ? 'Reply to Sprig' : 'What are you trying to work out?'}</label>
      <div className="ask-sprig-entry">
        <textarea id="sprig-help-question" value={question} maxLength={900} rows={2} ref={composer}
          onChange={event => setQuestion(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }
          }}
          placeholder={latest ? 'Reply to Sprig or add another detail…' : 'Name the plant and describe what you’re seeing'} />
        <button type="submit" className="journal-add-button" aria-describedby={connection ? 'sprig-private-ai-notice' : undefined}
          disabled={preparingPhoto || working || saving || (!question.trim() && !photo)}>
          {connection ? 'Send to Gemini' : availability === 'unavailable' ? 'Show starter guidance' : latest ? 'Send reply' : 'Ask with on-device AI'}
        </button>
      </div>
      <div className="ask-sprig-photo">
        <label htmlFor="sprig-help-photo">Add a plant or pest photo <small>(optional)</small></label>
        <input id="sprig-help-photo" type="file" accept="image/*"
          onChange={event => {
            void selectPhoto(event.currentTarget.files?.[0])
            event.currentTarget.value = ''
          }} />
        {preparingPhoto && <p role="status">Preparing the photo…</p>}
        {photoMessage && <p role="alert">{photoMessage}</p>}
        {photo && <div className="ask-sprig-photo-preview">
          <img src={photo.preview} alt="Photo ready to send to Sprig" />
          <button type="button" className="text-button" onClick={() => setPhoto(undefined)}>Remove photo</button>
        </div>}
        {!connection && availability === 'unavailable' && <p>{image
          ? 'Photo AI is unavailable here. Describe what you see to use the guides, or try text AI without the photo.'
          : 'Use a Sprig trial link for conversational replies on this device. Starter guides are available without a link.'}</p>}
        {!connection && (availability === 'downloadable' || availability === 'downloading') &&
          <p>The first AI reply may require a model download from Chrome.</p>}
        <p>Use Save chat to keep this conversation and its photos in this browser.</p>
      </div>
    </form>
    {!latest && <div className="ask-sprig-suggestions" aria-label="Example gardening questions">
      {examples.map(example => <button type="button" key={example} className="secondary-button"
        onClick={() => { setQuestion(example); composer.current?.focus() }}>{example}</button>)}
    </div>}
  </section>
}
