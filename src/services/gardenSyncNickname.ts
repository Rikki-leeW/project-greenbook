import type { GardenData, SyncedGardenerNickname } from '../types'
import { gardenSyncFingerprint, matchesGardenSyncBaseline } from './gardenSync'
import { reconcileGeneratedWeatherOnly } from './gardenSyncWeather'

export function sameNickname(left?: SyncedGardenerNickname, right?: SyncedGardenerNickname) {
  return left?.value === right?.value && left?.kind === right?.kind
}

/** Merge just a nickname if the full prior garden is proven, not merely similar. */
export async function reconcileGardenNickname(
  local: GardenData, remote: GardenData, fingerprint: string, syncedAt: string | undefined,
  baseline: SyncedGardenerNickname | undefined, signal?: AbortSignal,
): Promise<GardenData | undefined> {
  const localName = local.gardenerNickname
  const linkedName = remote.gardenerNickname
  if (!localName || sameNickname(localName, baseline)) return
  const base = { ...local, gardenerNickname: baseline }
  const possibleFingerprint = await gardenSyncFingerprint(base, signal)
  let garden: GardenData | undefined
  if (await matchesGardenSyncBaseline(base, possibleFingerprint, fingerprint, signal)) garden = remote
  else garden = await reconcileGeneratedWeatherOnly(base, remote, fingerprint, syncedAt, signal)
  if (!garden) return
  // A one-time migration from this browser can never replace a name already
  // published by another device, including a deliberately cleared name.
  if (localName.kind === 'legacy' && linkedName) return garden
  if (sameNickname(localName, linkedName)) return garden
  // Two explicit edits of the same preference are a real conflict, not a clock race.
  if (!sameNickname(linkedName, baseline)) return
  return { ...garden, gardenerNickname: localName }
}
