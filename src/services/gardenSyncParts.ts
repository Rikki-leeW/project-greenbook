import type { GardenData } from '../types'
import { validateGardenBackup } from './backup'
import { normalizeGardenData } from './storage'

export const gardenPartBytes = 1024 * 1024
export const gardenPartLimit = 256
const encoder = new TextEncoder()

export function canonicalGardenJson(value: unknown) {
  return JSON.stringify(value, (_, entry: unknown) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry
    return Object.fromEntries(Object.entries(entry).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
  })
}

function* gardenLines(garden: GardenData) {
  for (const [key, value] of Object.entries(normalizeGardenData(garden)).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    if (Array.isArray(value)) {
      yield canonicalGardenJson(['array', key])
      for (const item of value) yield canonicalGardenJson(['item', key, item])
    } else if (value !== undefined) {
      yield canonicalGardenJson(['field', key, value])
    }
  }
  yield '["end"]'
}

export function* gardenParts(garden: GardenData) {
  let part = new Uint8Array(gardenPartBytes)
  let used = 0
  for (const line of gardenLines(garden)) {
    const bytes = encoder.encode(line + '\n')
    for (let offset = 0; offset < bytes.length;) {
      const length = Math.min(bytes.length - offset, part.length - used)
      part.set(bytes.subarray(offset, offset + length), used)
      offset += length
      used += length
      if (used === part.length) {
        yield part
        part = new Uint8Array(gardenPartBytes)
        used = 0
      }
    }
  }
  if (used) yield part.slice(0, used)
}

export function gardenPartsReader() {
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const fields = Object.create(null) as Record<string, unknown>
  let fragments: string[] = []
  let ended = false
  const invalid = () => new Error('The linked garden download was incomplete or unreadable.')
  function consume(text: string) {
    const lines = text.split('\n')
    fragments.push(lines[0])
    if (lines.length === 1) return
    lines[0] = fragments.join('')
    fragments = [lines.pop() ?? '']
    for (const line of lines) {
      if (ended) throw invalid()
      const entry: unknown = JSON.parse(line)
      if (!Array.isArray(entry)) throw invalid()
      const [kind, key, value] = entry
      if (kind === 'end' && entry.length === 1) { ended = true; continue }
      if (typeof key !== 'string' || ['__proto__', 'prototype', 'constructor'].includes(key)) throw invalid()
      if (kind === 'array' && !Object.hasOwn(fields, key)) fields[key] = []
      else if (kind === 'field' && !Object.hasOwn(fields, key)) fields[key] = value
      else if (kind === 'item' && Array.isArray(fields[key])) fields[key].push(value)
      else throw invalid()
    }
  }
  return {
    append(bytes: ArrayBuffer) { consume(decoder.decode(bytes, { stream: true })) },
    finish() {
      consume(decoder.decode())
      if (!ended || fragments.some(Boolean)) throw invalid()
      return validateGardenBackup({
        backupFormat: 'sprig-garden-backup', backupVersion: 1, createdAt: new Date().toISOString(), gardenData: fields,
      }).gardenData
    },
  }
}
