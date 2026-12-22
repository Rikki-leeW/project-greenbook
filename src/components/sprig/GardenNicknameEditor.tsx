import { useId, useState } from 'react'
import { NICKNAME_LIMIT, normalizeGardenNickname } from '../../utils/gardenNickname'
import '../../css/garden-nickname.css'

export default function GardenNicknameEditor({ name, onSave, onFinish }: {
  name: string
  onSave: (name: string) => boolean
  onFinish?: () => void
}) {
  const [draft, setDraft] = useState(name)
  const [status, setStatus] = useState('')
  const id = useId()
  function save(value: string) {
    const clean = normalizeGardenNickname(value)
    setDraft(clean)
    const stored = onSave(clean)
    setStatus(!stored ? 'Updated for this visit only. This device could not save the change.'
      : clean ? 'Nickname saved on this device.' : 'Nickname removed.')
    if (stored) onFinish?.()
  }

  return <form className="garden-nickname-editor" onSubmit={event => { event.preventDefault(); save(draft) }}>
    <label htmlFor={id}>What should Sprig call you?</label>
    <input id={id} type="text" value={draft} placeholder="A first name or nickname"
      aria-describedby={id + '-hint'} maxLength={NICKNAME_LIMIT * 2}
      autoComplete="off" spellCheck={false}
      onChange={event => { setDraft(event.target.value); setStatus('') }} />
    <p id={id + '-hint'}>Optional. Up to {NICKNAME_LIMIT} characters. This stays on this device and isn’t shared or synced.</p>
    <div className="garden-nickname-actions">
      <button type="submit" className="secondary-button">Save nickname</button>
      {name && <button type="button" className="text-button" onClick={() => save('')}>Remove nickname</button>}
      {onFinish && <button type="button" className="text-button" onClick={onFinish}>Close</button>}
    </div>
    <p className="garden-nickname-status" role="status">{status}</p>
  </form>
}
