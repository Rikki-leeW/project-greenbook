import { useId, useState } from 'react'
import { NICKNAME_LIMIT, normalizeGardenNickname } from '../../utils/gardenNickname'
import '../../css/garden-nickname.css'

export default function GardenNicknameEditor({ name, onSave, onFinish }: {
  name: string
  onSave: (name: string) => boolean | Promise<boolean>
  onFinish?: () => void
}) {
  const [draft, setDraft] = useState(name)
  const [status, setStatus] = useState('')
  const [saving, setSaving] = useState(false)
  const id = useId()
  async function save(value: string) {
    if (saving) return
    const clean = normalizeGardenNickname(value)
    setDraft(clean)
    setSaving(true)
    try {
      const stored = await onSave(clean)
      setStatus(!stored ? 'Could not save the nickname. Your previous nickname is unchanged.'
        : clean ? 'Nickname saved.' : 'Nickname removed.')
      if (stored) onFinish?.()
    } finally { setSaving(false) }
  }

  return <form className="garden-nickname-editor" onSubmit={event => { event.preventDefault(); save(draft) }}>
    <label htmlFor={id}>What should Sprig call you?</label>
    <input id={id} type="text" value={draft} placeholder="A first name or nickname"
      aria-describedby={id + '-hint'} maxLength={NICKNAME_LIMIT * 2}
      autoComplete="off" spellCheck={false}
      onChange={event => { setDraft(event.target.value); setStatus('') }} />
    <p id={id + '-hint'}>Optional. Up to {NICKNAME_LIMIT} characters. It stays in this garden. If you link devices, it syncs with the garden.</p>
    <div className="garden-nickname-actions">
      <button type="submit" className="secondary-button" disabled={saving}>Save nickname</button>
      {name && <button type="button" className="text-button" disabled={saving} onClick={() => save('')}>Remove nickname</button>}
      {onFinish && <button type="button" className="text-button" disabled={saving} onClick={onFinish}>Close</button>}
    </div>
    <p className="garden-nickname-status" role="status">{status}</p>
  </form>
}
