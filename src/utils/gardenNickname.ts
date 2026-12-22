export const NICKNAME_LIMIT = 28
const KEY = 'gom-gardener-nickname-v1'

export function normalizeGardenNickname(value: string): string {
  // Keep names in any script, including emoji joiners. Remove control and bidi override marks.
  const clean = value.replace(/[\x00-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/g, ' ').replace(/\s+/gu, ' ').trim()
  const Segmenter = Intl.Segmenter
  const characters = Segmenter
    ? Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(clean), item => item.segment)
    : Array.from(clean)
  return characters.slice(0, NICKNAME_LIMIT).join('').trim()
}

export function readGardenNickname(): string {
  try { return normalizeGardenNickname(localStorage.getItem(KEY) ?? '') }
  catch { return '' }
}

export function persistGardenNickname(value: string): boolean {
  try {
    const name = normalizeGardenNickname(value)
    if (name) localStorage.setItem(KEY, name)
    else localStorage.removeItem(KEY)
    return true
  } catch { return false }
}
