import type { GardenData } from '../types'
import { parseGardenBackup, type SprigGardenBackup } from './backup'
import { sprigDatabase, writeGardenToDatabase, type SprigGardenLink } from './sprigDatabase'
import { normalizeGardenData } from './storage'

export const gardenSyncEnabled = Boolean(import.meta.env.VITE_GARDEN_SYNC_ENDPOINT)
const endpoint = import.meta.env.VITE_GARDEN_SYNC_ENDPOINT
const maxBytes = 48 * 1024 * 1024
const encode = new TextEncoder()

function checkGardenSize(garden: GardenData) {
  // Every string takes at least its UTF-16 length in a JSON upload. Reject
  // oversized gardens before making several copies of embedded photos.
  const pending: unknown[] = [garden]
  let minimumBytes = 0
  while (pending.length) {
    const value = pending.pop()
    if (typeof value === 'string') minimumBytes += value.length + 2
    else if (value && typeof value === 'object') {
      for (const child of Object.values(value)) pending.push(child)
    }
    if (minimumBytes + 28 > maxBytes) throw new Error(
      'This garden exceeds the 48 MB sync pilot limit. Your garden is still saved on this device.',
    )
  }
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

export function createGardenLinkCode() {
  return 'gom1-' + hex(crypto.getRandomValues(new Uint8Array(32)))
}

async function credentials(code: string) {
  if (!/^gom1-[0-9a-f]{64}$/.test(code)) throw new Error('Enter the full garden link code.')
  const digest = await crypto.subtle.digest('SHA-256', encode.encode('garden-sync-auth:' + code))
  const rawKey = await crypto.subtle.digest('SHA-256', encode.encode('garden-sync-encryption:' + code))
  return {
    authorization: 'Bearer ' + hex(new Uint8Array(digest)),
    key: await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt', 'decrypt']),
  }
}

export function gardenSyncContent(garden: GardenData) {
  checkGardenSize(garden)
  return JSON.stringify(normalizeGardenData(garden), (_, value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
  })
}

export async function gardenSyncFingerprint(content: string) {
  const digest = await crypto.subtle.digest('SHA-256', encode.encode(content))
  return hex(new Uint8Array(digest))
}

export function gardenHasLocalData(garden: GardenData) {
  return Object.values(garden).some(value =>
    Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null)
}

function responseRevision(response: Response) {
  const revision = response.headers.get('ETag')
  if (!revision || !/^"[1-9]\d*"$/.test(revision)) throw new Error('Garden sync returned an invalid version.')
  return revision
}

export async function fetchLinkedGarden(code: string, revision?: string) {
  const { authorization, key } = await credentials(code)
  const headers = new Headers({ Authorization: authorization })
  if (revision) headers.set('If-None-Match', revision)
  const response = await fetch(new URL('garden', endpoint), {
    headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(60_000),
  })
  if (response.status === 304) return null
  if (response.status === 404) throw new Error('This garden code could not be found.')
  if (!response.ok) throw new Error('Couldn’t reach your linked garden. Your local copy is still here.')
  const packet = await response.arrayBuffer()
  if (packet.byteLength < 29 || packet.byteLength > maxBytes) throw new Error('The linked garden file could not be read.')
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: packet.slice(0, 12) }, key, packet.slice(12))
  return {
    garden: parseGardenBackup(new TextDecoder().decode(plain)).gardenData,
    revision: responseRevision(response),
  }
}

export async function sendLinkedGarden(code: string, revision: string, content: string, pilotCode?: string) {
  const { authorization, key } = await credentials(code)
  const metadata: Omit<SprigGardenBackup, 'gardenData'> = {
    backupFormat: 'sprig-garden-backup', backupVersion: 1, createdAt: new Date().toISOString(),
  }
  const plain = encode.encode(JSON.stringify(metadata).slice(0, -1) + ',"gardenData":' + content + '}')
  const iv = crypto.getRandomValues(new Uint8Array(12))
  if (plain.byteLength + 28 > maxBytes) throw new Error('This garden exceeds the 48 MB sync pilot limit. Its local copy is still here.')
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)
  const headers = new Headers({
    Authorization: authorization,
    'Content-Type': 'application/octet-stream',
    'If-Match': revision,
  })
  if (pilotCode) headers.set('X-Pilot-Code', pilotCode)
  const response = await fetch(new URL('garden', endpoint), {
    method: 'PUT', headers, body: new Blob([iv, encrypted]), redirect: 'error', signal: AbortSignal.timeout(60_000),
  })
  if (response.status === 412) return null
  if (response.status === 403 && pilotCode) throw new Error('This pilot code could not start a linked garden.')
  if (!response.ok) throw new Error('Couldn’t send the garden. Your changes are still saved here.')
  return responseRevision(response)
}

// Store a pulled garden and its sync baseline together so a restart cannot
// mistake an interrupted download for a new local edit.
export async function commitGardenSync(
  expectedGarden: string,
  previousLink: SprigGardenLink | undefined,
  link: SprigGardenLink,
  garden?: GardenData,
) {
  return sprigDatabase.transaction('rw', sprigDatabase.gardenSnapshots, sprigDatabase.gardenLinks, async () => {
    const storedLink = await sprigDatabase.gardenLinks.get('link')
    const current = await sprigDatabase.gardenSnapshots.get('current')
    if (storedLink?.code !== previousLink?.code || storedLink?.revision !== previousLink?.revision ||
      !current || (garden && gardenSyncContent(current.gardenData) !== expectedGarden)) return false
    if (garden) await writeGardenToDatabase(garden)
    await sprigDatabase.gardenLinks.put(link)
    return true
  })
}
