import { useState } from 'react'
import { privateSprigConnection, type SprigPrivateConnection } from '../../utils/sprigPrivateAi'

const defaultEndpoint = import.meta.env.VITE_SPRIG_PRIVATE_ENDPOINT ?? ''

export default function SprigPrivateAiSettings({ connection, onConnect, busy }: {
  connection?: SprigPrivateConnection
  onConnect: (connection?: SprigPrivateConnection) => void
  busy: boolean
}) {
  const [error, setError] = useState('')

  return <details className="ask-sprig-private-settings">
    <summary>Private phone AI{connection && ' · set up for this tab'}</summary>
    {connection ? <>
      <p>Using {new URL(connection.endpoint).hostname} for Gemini replies.</p>
      <button type="button" className="secondary-button" onClick={() => onConnect(undefined)} disabled={busy}>Disconnect private AI</button>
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
      <p>Set up your private connection to get AI replies on a phone.</p>
      <label>Connection address<input type="url" name="endpoint" defaultValue={defaultEndpoint} placeholder="https://…" required /></label>
      <label>Private access code<input type="password" name="access-code" autoComplete="off" required /></label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="secondary-button" disabled={busy}>Use private AI in this tab</button>
    </form>}
  </details>
}
