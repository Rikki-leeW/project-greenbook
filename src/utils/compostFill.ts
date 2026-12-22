import type { CompostBatch, CompostRecords } from '../types/compost'
import { isCalendarDate } from './recordDate'

export interface CompostFillEstimate {
  percent: number
  recordedOn: string
}

/** Treat a real local calendar day as a date, not a timestamp. */
export function isCompostFillDate(value: unknown): value is string {
  return typeof value === 'string' && !value.startsWith('0000-') && isCalendarDate(value)
}

export function getCompostFillEstimate(batch: Pick<CompostBatch, 'fillLevelPercent' | 'fillLevelRecordedOn'>): CompostFillEstimate | undefined {
  const { fillLevelPercent: percent, fillLevelRecordedOn: recordedOn } = batch
  if (typeof percent !== 'number' || !Number.isInteger(percent) || percent < 0 || percent > 100 || !isCompostFillDate(recordedOn)) {
    return undefined
  }
  return { percent, recordedOn }
}

export function withCompostFillEstimate(batch: CompostBatch, estimate?: CompostFillEstimate): CompostBatch {
  const copy = { ...batch }
  delete copy.fillLevelPercent
  delete copy.fillLevelRecordedOn
  if (estimate) {
    const next = getCompostFillEstimate({ fillLevelPercent: estimate.percent, fillLevelRecordedOn: estimate.recordedOn })
    if (!next) throw new Error('Enter a whole percentage from 0 to 100 and a valid date.')
    copy.fillLevelPercent = next.percent
    copy.fillLevelRecordedOn = next.recordedOn
  }
  return copy
}

/** Only discard malformed new metadata; never infer or change older batch data. */
export function normalizeCompostFillEstimates(records: CompostRecords): CompostRecords {
  if (!Array.isArray(records.batches)) return records
  let changed = false
  const batches = records.batches.map(batch => {
    if (!batch || typeof batch !== 'object' || (!('fillLevelPercent' in batch) && !('fillLevelRecordedOn' in batch)) ||
      getCompostFillEstimate(batch)) return batch
    changed = true
    return withCompostFillEstimate(batch)
  })
  return changed ? { ...records, batches } : records
}
