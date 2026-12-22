import type { GardenPlan } from '../types'
import { isCalendarDate } from './recordDate'

export const WATERING_CHECK_LABEL = 'Watering check'
export type WateringCheckDraft = { plantId?: string; placeId?: string }

export function isWateringCheck(plan: Pick<GardenPlan, 'kind' | 'customKindLabel'>): boolean {
  return plan.kind === 'other' && plan.customKindLabel?.trim().toLowerCase() === WATERING_CHECK_LABEL.toLowerCase()
}

export function dueWateringChecks(plans: GardenPlan[], today: string): GardenPlan[] {
  return plans.filter(plan => isWateringCheck(plan) && plan.status === 'planned' && isCalendarDate(plan.date) && plan.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
}
