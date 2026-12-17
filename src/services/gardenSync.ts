import Dexie from 'dexie'
import type { GardenData } from '../types'
import { parseGardenBackup } from './backup'
import { sprigDatabase, writeGardenToDatabase, type SprigGardenLink } from './sprigDatabase'
import { normalizeGardenData } from './storage'
import { canonicalGardenJson, gardenPartLimit, gardenParts, gardenPartsReader } from './gardenSyncParts'

export const gardenSyncEnabled = Boolean(import.meta.env.VITE_GARDEN_SYNC_ENDPOINT)
const endpoint = import.meta.env.VITE_GARDEN_SYNC_ENDPOINT
const legacyLimit = 48 * 1024 * 1024
const encode = new TextEncoder()

function abortReason(signal: AbortSignal) {
  return signal.reason ?? new DOMException('Garden sync stopped.', 'AbortError')
}

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw abortReason(signal)
}

function abortable<T>(work: Promise<T>, signal?: AbortSignal) {
  if (!signal) return work
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(abortReason(signal))
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, { once: true })
    const remove = () => signal.removeEventListener('abort', abort)
    void work.then(value => { remove(); resolve(value) }, error => { remove(); reject(error) })
  })
}

function pause(ms: number, signal?: AbortSignal) {
  checkAbort(signal)
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(abortReason(signal!))
    }
    const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve() }, ms)
    signal?.addEventListener('abort', abort, { once: true })
  })
}

function requestDeadline(signal?: AbortSignal) {
  checkAbort(signal)
  const controller = new AbortController()
  const abort = () => controller.abort(abortReason(signal!))
  signal?.addEventListener('abort', abort, { once: true })
  // The same deadline covers both response headers and consumption of the body.
  const timeout = setTimeout(() => controller.abort(new DOMException('Garden sync request timed out.', 'TimeoutError')), 60_000)
  return {
    signal: controller.signal,
    dispose() {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', abort)
    },
  }
}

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

async function credentials(code: string, signal?: AbortSignal) {
  checkAbort(signal)
  if (!/^gom1-[0-9a-f]{64}$/.test(code)) throw new Error('Enter the full garden link code.')
  const digest = await abortable(crypto.subtle.digest('SHA-256', encode.encode('garden-sync-auth:' + code)), signal)
  const rawKey = await abortable(crypto.subtle.digest('SHA-256', encode.encode('garden-sync-encryption:' + code)), signal)
  return {
    authorization: 'Bearer ' + hex(new Uint8Array(digest)),
    key: await abortable(crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt', 'decrypt']), signal),
  }
}

async function fingerprintBytes(bytes: Uint8Array<ArrayBuffer>, signal?: AbortSignal) {
  checkAbort(signal)
  return hex(new Uint8Array(await abortable(crypto.subtle.digest('SHA-256', bytes), signal)))
}

export async function describeGardenSyncSnapshot(garden: GardenData, signal?: AbortSignal) {
  checkAbort(signal)
  const parts: string[] = []
  for (const bytes of gardenParts(garden)) {
    if (parts.length >= gardenPartLimit) throw new Error('This garden exceeds the 256 MB sync limit. Your garden is still saved on this device.')
    parts.push(await fingerprintBytes(bytes, signal))
  }
  return { fingerprint: 'v2:' + await fingerprintBytes(encode.encode(parts.join('')), signal), partCount: parts.length }
}
export async function gardenSyncFingerprint(garden: GardenData, signal?: AbortSignal) {
  return (await describeGardenSyncSnapshot(garden, signal)).fingerprint
}

export async function matchesGardenSyncBaseline(garden: GardenData, fingerprint: string, baseline: string, signal?: AbortSignal) {
  checkAbort(signal)
  if (fingerprint === baseline) return true
  if (baseline.startsWith('v2:') || aboveLegacyLimit(garden)) return false
  return await fingerprintBytes(encode.encode(canonicalGardenJson(normalizeGardenData(garden))), signal) === baseline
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
  signal?: AbortSignal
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
    const request = requestDeadline(options.signal)
    let retryStage: DownloadStage = stage
    try {
      const response = await fetch(url, {
        headers, cache: 'no-store', redirect: 'error', signal: request.signal,
      })
      checkAbort(options.signal)
      if (retryableUploadStatus(response.status)) {
        void response.body?.cancel().catch(() => {})
        throw new RetryableDownloadResponse()
      }
      const legacyBody = stage === 'manifest' && response.ok && response.headers.get('X-Garden-Chunks') === null
      if (legacyBody) retryStage = 'legacy'
      const packet = response.ok && (stage === 'part' || legacyBody) ? await response.arrayBuffer() : undefined
      checkAbort(options.signal)
      return { response, packet }
    } catch (error) {
      checkAbort(options.signal)
      if (!retryableDownloadError(error)) throw error
      if (attempt === 3) {
        const detail = retryStage === 'part' ? 'Download stopped at part ' + part + '.' :
          retryStage === 'legacy' ? 'The garden download stopped.' : 'The linked garden check did not finish.'
        throw new Error(detail + ' Your local garden is unchanged. Keep this app open and tap Sync now to try again.', { cause:error })
      }
    } finally {
      request.dispose()
    }
    checkAbort(options.signal)
    options.onRetry?.({ stage:retryStage, part, nextAttempt:attempt + 1 })
    await pause(650 * 2 ** (attempt - 1), options.signal)
  }
}

export async function fetchLinkedGarden(code: string, revision?: string, options: GardenDownloadOptions = {}) {
  const { signal } = options
  const { authorization, key } = await credentials(code, signal)
  checkAbort(signal)
  const headers = new Headers({ Authorization: authorization })
  if (revision) headers.set('If-None-Match', revision)
  const { response, packet:legacy } = await getGardenDownload(gardenUrl({}), headers, 'manifest', options)
  checkAbort(signal)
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
      checkAbort(signal)
      const plain = await abortable(crypto.subtle.decrypt({
        name: 'AES-GCM', iv: packet.slice(0, 12), additionalData: partContext(revisionTag, index),
      }, key, packet.slice(12)), signal)
      checkAbort(signal)
      reader.append(plain)
      options.onProgress?.(index + 1, parts)
    }
    checkAbort(signal)
    const garden = reader.finish()
    checkAbort(signal)
    return { garden, revision: revisionTag }
  }
  if (!legacy || legacy.byteLength < 29 || legacy.byteLength > legacyLimit) throw new Error('The linked garden file could not be read.')
  checkAbort(signal)
  const plain = await abortable(crypto.subtle.decrypt({ name: 'AES-GCM', iv: legacy.slice(0, 12) }, key, legacy.slice(12)), signal)
  checkAbort(signal)
  const garden = parseGardenBackup(new TextDecoder().decode(plain)).gardenData
  checkAbort(signal)
  return { garden, revision: revisionTag }
}

type UploadRetry = { stage: 'part' | 'finish'; part: number; nextAttempt: number }

function retryableUploadStatus(status: number) {
  return status === 408 || status === 429 || [500, 502, 503, 504, 520, 521, 522, 523, 524].includes(status)
}

async function sendUploadRequest(
  url: URL, init: RequestInit, onRetry: (nextAttempt: number) => void, signal?: AbortSignal,
) {
  for (let attempt = 1; ; attempt++) {
    const request = requestDeadline(signal)
    try {
      const response = await fetch(url, { ...init, signal: request.signal })
      checkAbort(signal)
      if (!retryableUploadStatus(response.status) || attempt === 3) return response
      void response.body?.cancel().catch(() => {})
    } catch (error) {
      checkAbort(signal)
      if (!retryableDownloadError(error) || attempt === 3) throw error
    } finally {
      request.dispose()
    }
    checkAbort(signal)
    onRetry(attempt + 1)
    await pause(1_000 * 2 ** (attempt - 1), signal)
  }
}

export async function sendLinkedGarden(
  code: string, revision: string, garden: GardenData, fingerprint: string, pilotCode?: string,
  onProgress?: (partsSent: number) => void,
  onRetry?: (retry: UploadRetry) => void,
  signal?: AbortSignal,
) {
  const { authorization, key } = await credentials(code, signal)
  const uploadHash = await fingerprintBytes(encode.encode(revision + fingerprint), signal)
  checkAbort(signal)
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
    checkAbort(signal)
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const encrypted = await abortable(crypto.subtle.encrypt({
      name: 'AES-GCM', iv, additionalData: partContext(target, index),
    }, key, bytes), signal)
    checkAbort(signal)
    const part = await sendUploadRequest(gardenUrl({ upload, part: String(index) }), {
      method: 'PUT', headers, body: new Blob([iv, encrypted]), redirect: 'error',
    }, nextAttempt => onRetry?.({ stage: 'part', part: index + 1, nextAttempt }), signal)
    checkAbort(signal)
    if (!accepted(part)) return null
    index++
    onProgress?.(index)
    checkAbort(signal)
  }
  const committed = await sendUploadRequest(gardenUrl({ upload, count: String(index) }), {
    method: 'POST', headers, redirect: 'error',
  }, nextAttempt => onRetry?.({ stage: 'finish', part: index, nextAttempt }), signal)
  checkAbort(signal)
  return accepted(committed) ? responseRevision(committed) : null
}

// Store a pulled garden and its sync baseline together so a restart cannot
// mistake an interrupted download for a new local edit.
export async function commitGardenSync(
  expectedUpdatedAt: string,
  previousLink: SprigGardenLink | undefined,
  link: SprigGardenLink,
  garden?: GardenData,
  signal?: AbortSignal,
) {
  checkAbort(signal)
  let abortTransaction: (() => void) | undefined
  try {
    return await sprigDatabase.transaction('rw', sprigDatabase.gardenSnapshots, sprigDatabase.gardenLinks, async () => {
      checkAbort(signal)
      const transaction = Dexie.currentTransaction
      abortTransaction = () => {
        // Once IndexedDB has committed, there is nothing left to abort.
        try { transaction?.abort() } catch { /* Transaction already closed. */ }
      }
      signal?.addEventListener('abort', abortTransaction, { once: true })
      const storedLink = await sprigDatabase.gardenLinks.get('link')
      checkAbort(signal)
      const current = await sprigDatabase.gardenSnapshots.get('current')
      checkAbort(signal)
      if (storedLink?.code !== previousLink?.code || storedLink?.revision !== previousLink?.revision ||
        !current || (garden && current.updatedAt !== expectedUpdatedAt)) return false
      if (garden) await writeGardenToDatabase(garden)
      checkAbort(signal)
      await sprigDatabase.gardenLinks.put(link)
      checkAbort(signal)
      return true
    })
  } catch (error) {
    checkAbort(signal)
    throw error
  } finally {
    if (abortTransaction) signal?.removeEventListener('abort', abortTransaction)
  }
}
