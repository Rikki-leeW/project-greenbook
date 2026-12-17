import type { GardenData } from '../types'
import { parseGardenBackup } from './backup'
import { sprigDatabase, writeGardenToDatabase, type SprigGardenLink } from './sprigDatabase'
import { normalizeGardenData } from './storage'
import { canonicalGardenJson, gardenPartLimit, gardenParts, gardenPartsReader } from './gardenSyncParts'

export const gardenSyncEnabled = Boolean(import.meta.env.VITE_GARDEN_SYNC_ENDPOINT)
const endpoint = import.meta.env.VITE_GARDEN_SYNC_ENDPOINT
const legacyLimit = 48 * 1024 * 1024
const encode = new TextEncoder()

function aboveLegacyLimit(garden: GardenData) {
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
    if (minimumBytes + 28 > legacyLimit) return true
  }
  return false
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

async function fingerprintBytes(bytes: Uint8Array<ArrayBuffer>) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
}

export async function describeGardenSyncSnapshot(garden: GardenData) {
  const parts: string[] = []
  for (const bytes of gardenParts(garden)) {
    if (parts.length >= gardenPartLimit) throw new Error('This garden exceeds the 256 MB sync limit. Your garden is still saved on this device.')
    parts.push(await fingerprintBytes(bytes))
  }
  return { fingerprint: 'v2:' + await fingerprintBytes(encode.encode(parts.join(''))), partCount: parts.length }
}
export async function gardenSyncFingerprint(garden: GardenData) {
  return (await describeGardenSyncSnapshot(garden)).fingerprint
}

export async function matchesGardenSyncBaseline(garden: GardenData, fingerprint: string, baseline: string) {
  if (fingerprint === baseline) return true
  if (baseline.startsWith('v2:') || aboveLegacyLimit(garden)) return false
  return await fingerprintBytes(encode.encode(canonicalGardenJson(normalizeGardenData(garden)))) === baseline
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

function gardenUrl(query: Record<string, string>) {
  const url = new URL('garden', endpoint)
  url.search = new URLSearchParams({ format: '2', ...query }).toString()
  return url
}

function partContext(revision: string, index: number) {
  return encode.encode(`garden-sync-v2:${revision}:${index}`)
}

type DownloadStage = 'manifest' | 'part' | 'legacy'
type DownloadRetry = { stage: DownloadStage; part?: number; nextAttempt: number }
type GardenDownloadOptions = {
  onProgress?: (received: number, total: number) => void
  onRetry?: (retry: DownloadRetry) => void
}

class RetryableDownloadResponse extends Error {}

function retryableDownloadError(error: unknown) {
  if (error instanceof TypeError || error instanceof RetryableDownloadResponse) return true
  if (!error || typeof error !== 'object') return false
  const name = 'name' in error ? error.name : undefined
  const message = 'message' in error ? error.message : undefined
  return name === 'AbortError' || name === 'TimeoutError' || message === 'Fetch is aborted'
}

async function getGardenDownload(
  url: URL, headers: Headers | Record<string, string>, stage: 'manifest' | 'part', options: GardenDownloadOptions, part?: number,
) {
  for (let attempt = 1; ; attempt++) {
    const controller = new AbortController()
    // Cover the response body as well as time to first byte. WebKit may
    // deliver headers and then abort while reading the packet.
    const timeout = setTimeout(() => controller.abort(), 60_000)
    let retryStage: DownloadStage = stage
    try {
      const response = await fetch(url, {
        headers, cache: 'no-store', redirect: 'error', signal: controller.signal,
      })
      if (retryableUploadStatus(response.status)) {
        void response.body?.cancel().catch(() => {})
        throw new RetryableDownloadResponse()
      }
      const legacyBody = stage === 'manifest' && response.ok && response.headers.get('X-Garden-Chunks') === null
      if (legacyBody) retryStage = 'legacy'
      const packet = response.ok && (stage === 'part' || legacyBody) ? await response.arrayBuffer() : undefined
      return { response, packet }
    } catch (error) {
      if (!retryableDownloadError(error)) throw error
      if (attempt === 3) {
        const detail = retryStage === 'part' ? 'Download stopped at part ' + part + '.' :
          retryStage === 'legacy' ? 'The garden download stopped.' : 'The linked garden check did not finish.'
        throw new Error(detail + ' Your local garden is unchanged. Keep this app open and tap Sync now to try again.', { cause:error })
      }
    } finally {
      clearTimeout(timeout)
    }
    options.onRetry?.({ stage:retryStage, part, nextAttempt:attempt + 1 })
    await new Promise(resolve => setTimeout(resolve, 650 * 2 ** (attempt - 1)))
  }
}

export async function fetchLinkedGarden(code: string, revision?: string, options: GardenDownloadOptions = {}) {
  const { authorization, key } = await credentials(code)
  const headers = new Headers({ Authorization: authorization })
  if (revision) headers.set('If-None-Match', revision)
  const { response, packet:legacy } = await getGardenDownload(gardenUrl({}), headers, 'manifest', options)
  if (response.status === 304) return null
  if (response.status === 404) throw new Error('This garden code could not be found.')
  if (!response.ok) throw new Error('Could not reach your linked garden. Your local copy is still here.')
  const revisionTag = responseRevision(response)
  const count = response.headers.get('X-Garden-Chunks')
  if (count !== null) {
    const parts = Number(count)
    if (!Number.isInteger(parts) || parts < 1 || parts > gardenPartLimit) throw new Error('Unexpected garden download size.')
    const reader = gardenPartsReader()
    options.onProgress?.(0, parts)
    for (let index = 0; index < parts; index++) {
      const { response:download, packet } = await getGardenDownload(gardenUrl({ part: String(index) }), {
        Authorization: authorization, 'If-Match': revisionTag,
      }, 'part', options, index + 1)
      if (!download.ok || !packet) throw new Error('The garden changed or the download stopped. Try syncing again.')
      const plain = await crypto.subtle.decrypt({
        name: 'AES-GCM', iv: packet.slice(0, 12), additionalData: partContext(revisionTag, index),
      }, key, packet.slice(12))
      reader.append(plain)
      options.onProgress?.(index + 1, parts)
    }
    return { garden: reader.finish(), revision: revisionTag }
  }
  if (!legacy || legacy.byteLength < 29 || legacy.byteLength > legacyLimit) throw new Error('The linked garden file could not be read.')
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: legacy.slice(0, 12) }, key, legacy.slice(12))
  return {
    garden: parseGardenBackup(new TextDecoder().decode(plain)).gardenData,
    revision: revisionTag,
  }
}

type UploadRetry = { stage: 'part' | 'finish'; part: number; nextAttempt: number }

function retryableUploadStatus(status: number) {
  return status === 408 || status === 429 || [500, 502, 503, 504, 520, 521, 522, 523, 524].includes(status)
}

async function sendUploadRequest(
  url: URL, init: RequestInit, onRetry: (nextAttempt: number) => void,
) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) })
      if (!retryableUploadStatus(response.status) || attempt === 3) return response
      await response.body?.cancel().catch(() => {})
    } catch (error) {
      const retryable = error instanceof TypeError || (error instanceof Error && error.name === 'TimeoutError')
      if (!retryable || attempt === 3) throw error
    }
    onRetry(attempt + 1)
    await new Promise(resolve => setTimeout(resolve, 1_000 * 2 ** (attempt - 1)))
  }
}

export async function sendLinkedGarden(
  code: string, revision: string, garden: GardenData, fingerprint: string, pilotCode?: string,
  onProgress?: (partsSent: number) => void,
  onRetry?: (retry: UploadRetry) => void,
) {
  const { authorization, key } = await credentials(code)
  const uploadHash = await fingerprintBytes(encode.encode(revision + fingerprint))
  const upload = uploadHash.slice(0, 36)
  const target = '"' + (Number(revision.slice(1, -1)) + 1) + '"'
  const headers = new Headers({
    Authorization: authorization,
    'Content-Type': 'application/octet-stream',
    'If-Match': revision,
  })
  if (pilotCode) headers.set('X-Pilot-Code', pilotCode)
  function accepted(response: Response) {
    if (response.status === 412) return false
    if (response.status === 403 && pilotCode) throw new Error('This pilot code could not start a linked garden.')
    if (response.status === 409) throw new Error('An earlier sync is still pending. Try again after it finishes.')
    if (!response.ok) throw new Error('Couldn’t send the garden. Your changes are still saved here.')
    return true
  }
  let index = 0
  for (const bytes of gardenParts(garden)) {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const encrypted = await crypto.subtle.encrypt({
      name: 'AES-GCM', iv, additionalData: partContext(target, index),
    }, key, bytes)
    const part = await sendUploadRequest(gardenUrl({ upload, part: String(index) }), {
      method: 'PUT', headers, body: new Blob([iv, encrypted]), redirect: 'error',
    }, nextAttempt => onRetry?.({ stage: 'part', part: index + 1, nextAttempt }))
    if (!accepted(part)) return null
    index++
    onProgress?.(index)
  }
  const committed = await sendUploadRequest(gardenUrl({ upload, count: String(index) }), {
    method: 'POST', headers, redirect: 'error',
  }, nextAttempt => onRetry?.({ stage: 'finish', part: index, nextAttempt }))
  return accepted(committed) ? responseRevision(committed) : null
}

// Store a pulled garden and its sync baseline together so a restart cannot
// mistake an interrupted download for a new local edit.
export async function commitGardenSync(
  expectedUpdatedAt: string,
  previousLink: SprigGardenLink | undefined,
  link: SprigGardenLink,
  garden?: GardenData,
) {
  return sprigDatabase.transaction('rw', sprigDatabase.gardenSnapshots, sprigDatabase.gardenLinks, async () => {
    const storedLink = await sprigDatabase.gardenLinks.get('link')
    const current = await sprigDatabase.gardenSnapshots.get('current')
    if (storedLink?.code !== previousLink?.code || storedLink?.revision !== previousLink?.revision ||
      !current || (garden && current.updatedAt !== expectedUpdatedAt)) return false
    if (garden) await writeGardenToDatabase(garden)
    await sprigDatabase.gardenLinks.put(link)
    return true
  })
}
