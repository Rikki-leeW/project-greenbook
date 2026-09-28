import { useState, type FormEvent } from 'react'
import FormTemplate from '../templates/FormTemplate'
import type { GrowingPlace, GrowingSetup, PlantStory } from '../../types'
import {
  getPlantCurrentQuantity,
  type PlantStorySplitAllocationInput,
  type PlantStorySplitRequest,
} from '../../utils/plantLineage'

interface SplitPlantStoryFormProps {
  plant: PlantStory
  growingPlaces: GrowingPlace[]
  growingSetups: GrowingSetup[]
  onSplit: (request: PlantStorySplitRequest) => string | undefined
  onClose: () => void
}

interface AllocationDraft extends PlantStorySplitAllocationInput {
  id: string
}

function today(): string {
  const date = new Date()
  return [
    date.getFullYear(),
    `${date.getMonth() + 1}`.padStart(2, '0'),
    `${date.getDate()}`.padStart(2, '0'),
  ].join('-')
}

function createAllocation(
  quantity: number,
  displayName: string,
): AllocationDraft {
  return {
    id: crypto.randomUUID(),
    quantity,
    outcome: 'plant-story',
    displayName,
  }
}

export default function SplitPlantStoryForm({
  plant,
  growingPlaces,
  growingSetups,
  onSplit,
  onClose,
}: SplitPlantStoryFormProps) {
  const trackedQuantity = getPlantCurrentQuantity(plant)
  const firstQuantity = Math.max(1, Math.floor(trackedQuantity / 2))
  const secondQuantity = Math.max(1, trackedQuantity - firstQuantity)
  const [date, setDate] = useState(today())
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [allocations, setAllocations] = useState<AllocationDraft[]>([
    createAllocation(firstQuantity, `${plant.displayName} - group 1`),
    createAllocation(secondQuantity, `${plant.displayName} - group 2`),
  ])

  const allocatedQuantity = allocations.reduce(
    (total, allocation) => total + (Number(allocation.quantity) || 0),
    0,
  )

  function updateAllocation(
    id: string,
    update: Partial<AllocationDraft>,
  ) {
    setAllocations(current =>
      current.map(allocation =>
        allocation.id === id
          ? { ...allocation, ...update }
          : allocation,
      ),
    )
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const result = onSplit({
      sourcePlantStoryId: plant.id,
      date,
      notes,
      allocations: allocations.map(allocation => ({
        quantity: allocation.quantity,
        outcome: allocation.outcome,
        displayName: allocation.displayName,
        growingPlaceId: allocation.growingPlaceId,
        growingSetupIds: allocation.growingSetupIds,
        notes: allocation.notes,
      })),
    })

    if (result) {
      setError(result)
      return
    }

    onClose()
  }

  return (
    <div className="form-backdrop">
      <FormTemplate
        ariaLabelledBy="split-plant-story-title"
        className="split-plant-story-panel"
        onClose={onClose}
      >
        <h2 id="split-plant-story-title" className="notebook-page-title">
          Separate this planting
        </h2>

        <p className="notebook-page-intro">
          Divide {plant.displayName} into new Plant Stories while keeping their shared beginning.
        </p>

        <form className="add-plant-form" onSubmit={submit}>
          <section className="sprig-form-section growing-setup-details">
            <p className="section-label">The split point</p>

            <label>
              Date
              <input
                type="date"
                required
                value={date}
                onChange={event => setDate(event.target.value)}
              />
            </label>

            <p className="form-whisper">
              This story currently follows {trackedQuantity}{' '}
              {trackedQuantity === 1 ? 'plant or starting piece' : 'plants or starting pieces'}.
              Every one must be allocated below.
            </p>
          </section>

          {allocations.map((allocation, index) => (
            <section
              key={allocation.id}
              className="sprig-form-section growing-setup-details"
            >
              <p className="section-label">Allocation {index + 1}</p>

              <label>
                What happened?
                <select
                  value={allocation.outcome}
                  onChange={event =>
                    updateAllocation(allocation.id, {
                      outcome: event.target.value as AllocationDraft['outcome'],
                    })
                  }
                >
                  <option value="plant-story">Continue as a Plant Story</option>
                  <option value="failed">Did not make it</option>
                </select>
              </label>

              <label>
                Quantity
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={allocation.quantity}
                  onChange={event =>
                    updateAllocation(allocation.id, {
                      quantity: Number(event.target.value),
                    })
                  }
                />
              </label>

              {allocation.outcome === 'plant-story' && (
                <>
                  <label>
                    New Plant Story name
                    <input
                      type="text"
                      required
                      value={allocation.displayName ?? ''}
                      onChange={event =>
                        updateAllocation(allocation.id, {
                          displayName: event.target.value,
                        })
                      }
                    />
                  </label>

                  <label>
                    Growing Place
                    <select
                      value={allocation.growingPlaceId ?? ''}
                      onChange={event =>
                        updateAllocation(allocation.id, {
                          growingPlaceId: event.target.value || undefined,
                        })
                      }
                    >
                      <option value="">Keep the current place</option>
                      {growingPlaces.map(place => (
                        <option key={place.id} value={place.id}>
                          {place.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Growing Recipe or setup
                    <select
                      value={allocation.growingSetupIds?.[0] ?? ''}
                      onChange={event =>
                        updateAllocation(allocation.id, {
                          growingSetupIds: event.target.value
                            ? [event.target.value]
                            : undefined,
                        })
                      }
                    >
                      <option value="">Keep the current setup</option>
                      {growingSetups.map(setup => (
                        <option key={setup.id} value={setup.id}>
                          {setup.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              <label>
                Notes
                <textarea
                  rows={2}
                  value={allocation.notes ?? ''}
                  onChange={event =>
                    updateAllocation(allocation.id, {
                      notes: event.target.value,
                    })
                  }
                  placeholder="Optional detail about this part of the planting"
                />
              </label>

              {allocations.length > 2 && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() =>
                    setAllocations(current =>
                      current.filter(item => item.id !== allocation.id),
                    )
                  }
                >
                  Remove allocation
                </button>
              )}
            </section>
          ))}

          <section className="sprig-form-section growing-setup-details">
            <button
              type="button"
              className="secondary-button"
              onClick={() =>
                setAllocations(current => [
                  ...current,
                  createAllocation(1, `${plant.displayName} - group ${current.length + 1}`),
                ])
              }
            >
              Add another allocation
            </button>

            <p className="form-whisper" aria-live="polite">
              Allocated: {allocatedQuantity} of {trackedQuantity}
            </p>

            <label>
              Notes about the split
              <textarea
                rows={3}
                value={notes}
                onChange={event => setNotes(event.target.value)}
                placeholder="Why the batch was separated, or anything worth remembering"
              />
            </label>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </section>

          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="enter-button">
              Create the new Plant Stories
            </button>
          </div>
        </form>
      </FormTemplate>
    </div>
  )
}
