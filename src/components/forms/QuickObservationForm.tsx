import { useRef, useState, type FormEvent } from 'react'
import type { GardenNote, GrowingPlace, SprigPhotoMetadata } from '../../types'
import SprigPhotoPicker from '../photos/SprigPhotoPicker'
import FormTemplate from '../templates/FormTemplate'

export default function QuickObservationForm({ onSave, onClose, place, initialPhoto }: {
  onSave: (note: GardenNote) => Promise<boolean>
  onClose: () => void
  initialPhoto?: { url: string; date?: string }
  place?: Pick<GrowingPlace, 'id' | 'name'>
}) {
  const [body, setBody] = useState('')
  const [date, setDate] = useState('')
  const [photoUrls, setPhotoUrls] = useState<string[]>(() => initialPhoto ? [initialPhoto.url] : [])
  const [photoMetadata, setPhotoMetadata] = useState<(SprigPhotoMetadata | undefined)[]>(() => initialPhoto?.date ? [{ photoDate: initialPhoto.date, photoUrl: initialPhoto.url }] : [])
  const [isSaving, setIsSaving] = useState(false)
  const [isPreparingPhoto, setIsPreparingPhoto] = useState(false)
  const [error, setError] = useState('')
  const saving = useRef(false)
  const canSave = !!body.trim() || photoUrls.length > 0
  const close = () => { if (!saving.current) onClose() }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave || saving.current || isPreparingPhoto) return
    saving.current = true
    setIsSaving(true)
    setError('')
    try {
      const text = body.trim()
      const saved = await onSave({
        id: crypto.randomUUID(),
        kind: 'observation',
        origin: 'sprig-note',
        category: place ? 'Place change' : undefined,
        relationships: place ? [{ targetType: 'growing-place', targetId: place.id, label: place.name }] : undefined,
        title: text ? undefined : photoUrls.length > 1 ? 'Garden photos' : 'Garden photo',
        body: text,
        noteDate: date || undefined,
        photoUrls: photoUrls.length ? photoUrls : undefined,
        photoMetadata: photoUrls.length ? photoMetadata : undefined,
        createdAt: new Date().toISOString(),
      })
      if (!saved) setError('Could not save this yet. Your draft is still here. Please try again.')
    } catch {
      setError('Could not save this yet. Your draft is still here. Please try again.')
    } finally {
      saving.current = false
      setIsSaving(false)
    }
  }

  return <div className="form-backdrop">
    <FormTemplate ariaLabelledBy="quick-observation-title" onClose={close}>
      <h2 id="quick-observation-title" className="notebook-page-title">{place ? 'Record a change to this place' : 'Save a photo or note'}</h2>
      <button type="button" className="close-button" aria-label="Close photo or note form" disabled={isSaving} onClick={close}>×</button>
      <form className="add-plant-form" onSubmit={event => void save(event)} aria-busy={isSaving}>
        <p className="form-whisper">{place ? 'This will be linked to ' + place.name + '. Add a note, a photo, or both. Leave the date blank if you don’t know it.' : 'Add a photo, a note, or both. You can add dates and links later in Garden Notes.'}</p>
        <label>{place ? 'What changed? (optional)' : 'What did you notice? (optional)'}
          <textarea rows={3} value={body} onChange={event => setBody(event.target.value)} disabled={isSaving}
            placeholder={place ? 'e.g. Added compost and moved the shade sail.' : 'e.g. The leaves are curling on the sunny side.'} />
        </label>
        <fieldset disabled={isSaving} className="quick-observation-photos">
          <SprigPhotoPicker photoUrls={photoUrls} onChange={setPhotoUrls}
            photoMetadata={photoMetadata} onPhotoMetadataChange={setPhotoMetadata}
            onProcessingChange={setIsPreparingPhoto}
            title="Photos (optional)" helperText="" addButtonText="Add a photo"
            photoAltPrefix="Observation photograph" maxPhotos={12} />
        </fieldset>
        <details>
          <summary>Add the date (optional)</summary>
          <label>{place ? 'When did it happen?' : 'When did you notice it?'}
            <input type="date" value={date} onChange={event => setDate(event.target.value)} disabled={isSaving} />
          </label>
        </details>
        {error && <p role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="secondary-button" onClick={close} disabled={isSaving}>Cancel</button>
          <button type="submit" className="enter-button" disabled={!canSave || isSaving || isPreparingPhoto}>
            {isSaving ? 'Saving…' : place ? 'Save place change' : 'Save observation'}
          </button>
        </div>
      </form>
    </FormTemplate>
  </div>
}
