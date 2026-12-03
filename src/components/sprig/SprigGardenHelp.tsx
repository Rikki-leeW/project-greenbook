import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { processSprigPhoto } from '../../utils/photoUtils'
import { sprigStarterGuides } from '../../utils/sprigGardenGuidance'
import { askSprigForAdvice, sprigModelAvailability } from '../../utils/sprigModel'
import type { SprigAdvice } from '../../utils/sprigModel'

const examples = ['How often should I water tomatoes in a pot?', 'What is chewing holes in my broccoli?',
  'What could be causing white patches on my zucchini leaves?']
const maxPhotoBytes = 20 * 1024 * 1024

export default function SprigGardenHelp({ initialQuestion }: { initialQuestion: string }) {
  const [question, setQuestion] = useState(initialQuestion)
  const [photo, setPhoto] = useState<{ preview: string; blob: Blob }>()
  const [photoMessage, setPhotoMessage] = useState('')
  const [preparingPhoto, setPreparingPhoto] = useState(false)
  const [asked, setAsked] = useState<{ question: string; withPhoto: boolean }>()
  const [advice, setAdvice] = useState<SprigAdvice>()
  const [progress, setProgress] = useState('')
  const [failure, setFailure] = useState('')
  const [modelStatus, setModelStatus] = useState<{ image: boolean; supported: boolean }>()
  const request = useRef<AbortController | null>(null)
  const photoSequence = useRef(0)
  const image = Boolean(photo)
  const modelSupported = modelStatus?.image === image ? modelStatus.supported : undefined
  const guides = asked ? sprigStarterGuides(asked.question, asked.withPhoto) : []

  useEffect(() => {
    let current = true
    void sprigModelAvailability(image).then(status => {
      if (current) setModelStatus({ image, supported: status !== 'unavailable' })
    })
    return () => { current = false }
  }, [image])

  useEffect(() => () => {
    request.current?.abort()
    photoSequence.current += 1
  }, [])

  function clearAnswer() {
    request.current?.abort()
    request.current = null
    setProgress('')
    setAsked(undefined)
    setAdvice(undefined)
    setFailure('')
  }

  async function selectPhoto(file?: File) {
    if (!file) return
    const sequence = ++photoSequence.current
    clearAnswer()
    setPhoto(undefined)
    setPreparingPhoto(false)
    setPhotoMessage('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > maxPhotoBytes) {
      setPhotoMessage('Choose a JPEG, PNG or WebP photo up to 20 MB.')
      return
    }
    setPreparingPhoto(true)
    try {
      const preview = await processSprigPhoto(file, { maxWidth: 1024, maxHeight: 1024 })
      if (sequence !== photoSequence.current) return
      const bytes = Uint8Array.from(atob(preview.split(',')[1]), character => character.charCodeAt(0))
      setPhoto({ preview, blob: new Blob([bytes], { type: 'image/jpeg' }) })
    } catch {
      if (sequence === photoSequence.current) setPhotoMessage('Sprig couldn’t open this photo. Try another image.')
    } finally {
      if (sequence === photoSequence.current) setPreparingPhoto(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = question.trim() || (photo ? 'What could be affecting this plant?' : '')
    if (!value || preparingPhoto || request.current) return
    setAsked({ question: value, withPhoto: image })
    setAdvice(undefined)
    setFailure('')
    if (modelSupported === false) return

    const controller = new AbortController()
    request.current = controller
    setProgress('Checking on-device AI…')
    try {
      const answer = await askSprigForAdvice(value, photo?.blob, controller.signal, message => {
        if (!controller.signal.aborted) setProgress(message)
      })
      if (!controller.signal.aborted) setAdvice(answer)
    } catch {
      if (!controller.signal.aborted) setFailure(image
        ? 'Sprig couldn’t analyse this photo. Try a sharper close-up, or remove it and describe what you see.'
        : 'Sprig couldn’t generate an AI answer. You can try again or use the starter guides.')
    } finally {
      if (request.current === controller) {
        request.current = null
        setProgress('')
      }
    }
  }

  return <>
    <section className="ask-sprig-panel" aria-labelledby="sprig-help-question-label">
      <form className="ask-sprig-form" onSubmit={event => void submit(event)}>
        <label id="sprig-help-question-label" htmlFor="sprig-help-question">What are you trying to work out?</label>
        <div className="ask-sprig-entry">
          <input id="sprig-help-question" type="text" value={question} maxLength={900}
            onChange={event => setQuestion(event.target.value)} placeholder="Name the plant and describe what you’re seeing" />
          <button type="submit" className="journal-add-button" disabled={preparingPhoto || Boolean(progress) || (!question.trim() && !photo)}>
            {modelSupported === false ? 'Show starter guidance' : 'Ask with on-device AI'}
          </button>
        </div>
        <div className="ask-sprig-photo">
          <label htmlFor="sprig-help-photo">Add a plant or pest photo <small>(optional)</small></label>
          <input id="sprig-help-photo" type="file" accept="image/jpeg,image/png,image/webp"
            onChange={event => {
              void selectPhoto(event.currentTarget.files?.[0])
              event.currentTarget.value = ''
            }} />
          {preparingPhoto && <p role="status">Preparing the photo…</p>}
          {photoMessage && <p role="alert">{photoMessage}</p>}
          {photo && <div className="ask-sprig-photo-preview">
            <img src={photo.preview} alt="Photo selected for Sprig to examine" />
            <button type="button" className="text-button" onClick={() => { setPhoto(undefined); clearAnswer() }}>Remove photo</button>
          </div>}
          <p>Your question and photo stay on this device. Photos used here are temporary.</p>
          {modelSupported === false && <p>{image
            ? 'Photo AI is unavailable on this browser or device. Describe what you see to use the guides, or try text AI without the photo.'
            : 'On-device AI is unavailable on this browser or device. You can still use the starter guides.'}</p>}
          {modelSupported === true && <p>The first AI answer may require a model download from Chrome.</p>}
        </div>
      </form>
      <div className="ask-sprig-suggestions" aria-label="Example gardening questions">
        {examples.map(example => <button type="button" key={example} className="secondary-button"
          onClick={() => setQuestion(example)}>{example}</button>)}
      </div>
    </section>
    {asked && <section className="ask-sprig-answer" aria-live="polite">
      <div className="ask-sprig-answer-heading"><h2>{asked.question}</h2></div>
      {progress && <div className="ask-sprig-progress"><p role="status">{progress}</p>
        <button type="button" className="text-button" onClick={() => {
          request.current?.abort(); request.current = null; setProgress('')
        }}>Stop</button></div>}
      {failure && <p role="status">{failure}</p>}
      {advice && <article className="sprig-smart-insight">
        <h3>General gardening guidance · AI</h3>
        <p className="ask-sprig-advice">{advice.answer}</p>
        {advice.checks.length > 0 && <ul>{advice.checks.map((check, index) => <li key={index}>{check}</li>)}</ul>}
        {advice.followUp && <p><strong>To narrow it down</strong> {advice.followUp}</p>}
        {asked.withPhoto && <p>Photo suggestions are possibilities to check.</p>}
      </article>}
      {guides.map(guide => <article className="sprig-smart-insight" key={guide.title}>
        <p className="sprig-smart-eyebrow">Starter guide</p>
        <h3>{guide.title}</h3>
        {!advice && <><p>{guide.answer}</p><p>{guide.followUp}</p></>}
        <ul>{guide.links.map(link => <li key={link.url}>
          <a href={link.url} target="_blank" rel="noreferrer">{link.label}</a>
        </li>)}</ul>
      </article>)}
      {!progress && !advice && !guides.length && <p>The starter guides cover watering, pests and plant health. Try including the plant name and what you’ve noticed.</p>}
    </section>}
  </>
}
