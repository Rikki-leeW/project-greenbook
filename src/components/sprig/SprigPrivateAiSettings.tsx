import { useState } from 'react'
import { defaultSprigEndpoint, privateSprigConnection, type SprigPrivateConnection } from '../../utils/sprigPrivateAi'
import { createSprigTrialLink } from '../../utils/sprigTrialAi'

export default function SprigPrivateAiSettings({ connection, onConnect, busy }: {
  connection?: SprigPrivateConnection
  onConnect: (connection?: SprigPrivateConnection) => void
  busy: boolean
}) {
  const [error, setError] = useState('')
  const [trialLink, setTrialLink] = useState<Awaited<ReturnType<typeof createSprigTrialLink>>>()
  const [creating, setCreating] = useState(false)

  return <details className="ask-sprig-private-settings">
    <summary>{connection ? 'Private AI and trial invites' : 'Private AI setup'}</summary>
    {connection ? <>
      <p>Using {new URL(connection.endpoint).hostname} for Gemini replies.</p>
      <button type="button" className="secondary-button" disabled={busy || creating} onClick={async () => {
        setCreating(true)
        setError('')
        try {
          setTrialLink(await createSprigTrialLink(connection))
        } catch (cause) {
          setError(cause instanceof Error && !(cause instanceof TypeError)
            ? cause.message : 'Sprig couldn’t reach the trial service.')
        } finally {
          setCreating(false)
        }
      }}>{creating ? 'Creating…' : 'Create a trial link'}</button>
      {trialLink && <label>Share this link privately with one tester. It allows up to {trialLink.requests} AI requests over {trialLink.days} days.
        <input type="url" readOnly value={trialLink.url} onFocus={event => event.currentTarget.select()} />
      </label>}
      {error && <p role="alert">{error}</p>}
      <button type="button" className="secondary-button" onClick={() => {
        setTrialLink(undefined)
        setError('')
        onConnect(undefined)
      }} disabled={busy || creating}>Disconnect private AI</button>
    </> : <form className="ask-sprig-form ask-sprig-private-form" onSubmit={event => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      setError('')
      try {
        onConnect(privateSprigConnection(String(form.get('endpoint')), String(form.get('access-code'))))
      } catch {
        setError('Enter your private Sprig connection’s HTTPS address and access code.')
      }
    }}>
      <p>Enter your private access code to get conversational replies on this device. Gemini receives the messages and photos you send in this chat.</p>
      <label>Connection address<input type="url" name="endpoint" defaultValue={defaultSprigEndpoint} placeholder="https://…" required /></label>
      <label>Private access code<input type="password" name="access-code" autoComplete="off" required /></label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="secondary-button" disabled={busy}>Use private AI in this tab</button>
    </form>}
  </details>
}
