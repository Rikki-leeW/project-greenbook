import { useState } from 'react'
import type { SprigPrivateConnection } from '../../utils/sprigPrivateAi'
import { activateSprigTrial, clearSprigTrialLink, readSprigTrialLink } from '../../utils/sprigTrialAi'

export default function SprigTrialAiSettings({ connected, busy, onConnect }: {
  connected: boolean
  busy: boolean
  onConnect: (connection?: SprigPrivateConnection) => void
}) {
  const [invite, setInvite] = useState(readSprigTrialLink)
  const [showPaste, setShowPaste] = useState(false)
  const [activating, setActivating] = useState(false)
  const [error, setError] = useState('')

  if (!invite && !showPaste) {
    return <div className="ask-sprig-chat-actions">
      <button type="button" className="text-button" disabled={busy} onClick={() => setShowPaste(true)}>
        {connected ? 'Use another Sprig trial link' : 'Use a Sprig trial link'}
      </button>
      {connected && <button type="button" className="text-button" disabled={busy} onClick={() => onConnect(undefined)}>
        Disconnect trial AI
      </button>}
    </div>
  }

  return <form className="ask-sprig-form ask-sprig-private-form" onSubmit={async event => {
    event.preventDefault()
    if (busy || activating) return
    const value = invite ?? String(new FormData(event.currentTarget).get('trial-link') ?? '')
    setActivating(true)
    setError('')
    try {
      const connection = await activateSprigTrial(value)
      clearSprigTrialLink()
      setInvite(null)
      setShowPaste(false)
      onConnect(connection)
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof TypeError)
        ? cause.message : 'Sprig couldn’t reach the trial service. Check your connection and try again.')
    } finally {
      setActivating(false)
    }
  }}>
    <p>Enable Sprig chat to ask questions, send a photo and follow up. Google Gemini receives recent messages and photos from this chat when you ask for a reply.</p>
    {!invite && <label>Sprig trial link<input name="trial-link" type="url" autoComplete="off" required /></label>}
    {error && <p role="alert">{error}</p>}
    <div className="ask-sprig-chat-actions">
      <button type="submit" className="secondary-button" disabled={busy || activating}>
        {activating ? 'Checking trial link…' : 'Enable Sprig chat'}
      </button>
      <button type="button" className="text-button" disabled={activating} onClick={() => {
        clearSprigTrialLink()
        setInvite(null)
        setShowPaste(false)
        setError('')
      }}>Cancel</button>
    </div>
  </form>
}
