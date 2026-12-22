export interface CompostSetup {
  id: string
  name: string
  method: string
  location: string
  continuous: boolean
}

export interface CompostBatch {
  id: string
  setupId: string
  started: string
  materials: string
  /** Latest explicitly recorded vessel-fill estimate, independent of readiness. */
  fillLevelPercent?: number
  /** Local calendar date on which the estimate was made (YYYY-MM-DD). */
  fillLevelRecordedOn?: string
  sealed?: string
  finished?: string
  emptied?: string
  ingredientId?: string
}

export interface CompostEntry {
  id: string
  batchId: string
  date: string
  kind: 'check' | 'addition' | 'harvest'
  temperature?: string
  reading?: string
  unit?: string
  moisture?: string
  actions?: string[]
  note?: string
  photo?: string
}

export interface CompostTransfer {
  id: string
  from: string
  to: string
  date: string
  portion: string
  note: string
}

export interface CompostApplication {
  id: string
  batchId?: string
  date: string
  material: 'Compost' | 'Compost tea'
  amount: string
  note: string
  plantIds: string[]
  bedId?: string
}

export interface CompostRecords {
  setups: CompostSetup[]
  batches: CompostBatch[]
  entries: CompostEntry[]
  transfers: CompostTransfer[]
  applications: CompostApplication[]
}
