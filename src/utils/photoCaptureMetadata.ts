import { isCalendarDate } from './recordDate'

export interface PhotoCaptureMetadata {
  captureDate?: string
  captureTime?: string
  captureOffset?: string
}

function ascii(view: DataView, start: number, length: number): string {
  if (start < 0 || length < 0 || start + length > view.byteLength) return ''
  return Array.from({ length }, (_, index) => String.fromCharCode(view.getUint8(start + index))).join('')
}

function readTiffCapture(view: DataView): PhotoCaptureMetadata {
  const order = ascii(view, 0, 2)
  if (view.byteLength < 8 || (order !== 'II' && order !== 'MM')) return {}
  const little = order === 'II'
  if (view.getUint16(2, little) !== 42) return {}

  function findTag(directory: number, tag: number): number | undefined {
    if (directory < 8 || directory + 2 > view.byteLength) return
    const count = view.getUint16(directory, little)
    const entries = directory + 2
    if (entries + count * 12 > view.byteLength) return
    for (let offset = entries; offset < entries + count * 12; offset += 12) {
      if (view.getUint16(offset, little) === tag) return offset
    }
  }

  function readAsciiTag(directory: number, tag: number): string {
    const entry = findTag(directory, tag)
    if (entry === undefined || view.getUint16(entry + 2, little) !== 2) return ''
    const length = view.getUint32(entry + 4, little)
    if (length === 0 || length > 40) return ''
    const start = length <= 4 ? entry + 8 : view.getUint32(entry + 8, little)
    return ascii(view, start, length).replace(/\0.*$/, '').trim()
  }

  const pointer = findTag(view.getUint32(4, little), 0x8769)
  if (pointer === undefined || view.getUint16(pointer + 2, little) !== 4 ||
    view.getUint32(pointer + 4, little) !== 1) return {}
  const exif = view.getUint32(pointer + 8, little)
  const original = readAsciiTag(exif, 0x9003)
  const match = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(original)
  if (!match) return {}
  const captureDate = `${match[1]}-${match[2]}-${match[3]}`
  if (!isCalendarDate(captureDate) || captureDate.startsWith('0000')) return {}
  const captureTime = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(match[4]) ? match[4] : undefined
  const offset = readAsciiTag(exif, 0x9011)
  return {
    captureDate,
    captureTime,
    captureOffset: /^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(offset) ? offset : undefined,
  }
}

function payload(view: DataView, start: number, length: number): PhotoCaptureMetadata {
  if (start < 0 || length < 8 || start + length > view.byteLength) return {}
  const prefix = ascii(view, start, 6) === 'Exif\0\0' ? 6 : 0
  return readTiffCapture(new DataView(view.buffer, view.byteOffset + start + prefix, length - prefix))
}

/** Read only the original capture date, time and offset. Ignore file dates and GPS data. */
export function readPhotoCaptureMetadata(buffer: ArrayBuffer): PhotoCaptureMetadata {
  const view = new DataView(buffer)
  if (view.byteLength < 8) return {}

  if (view.getUint16(0) === 0xffd8) {
    let position = 2
    while (position + 4 <= view.byteLength && view.getUint8(position++) === 0xff) {
      while (position < view.byteLength && view.getUint8(position) === 0xff) position++
      if (position + 3 > view.byteLength) break
      const marker = view.getUint8(position++)
      if (marker === 0xda || marker === 0xd9) break
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
      const length = view.getUint16(position)
      if (length < 2 || position + length > view.byteLength) break
      if (marker === 0xe1 && length >= 8 && ascii(view, position + 2, 6) === 'Exif\0\0') {
        return payload(view, position + 2, length - 2)
      }
      position += length
    }
  } else if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    for (let position = 8; position + 12 <= view.byteLength;) {
      const length = view.getUint32(position)
      if (position + 12 + length > view.byteLength) break
      const name = ascii(view, position + 4, 4)
      if (name === 'eXIf') return payload(view, position + 8, length)
      if (name === 'IEND') break
      position += 12 + length
    }
  } else if (ascii(view, 0, 4) === 'RIFF' && ascii(view, 8, 4) === 'WEBP') {
    for (let position = 12; position + 8 <= view.byteLength;) {
      const length = view.getUint32(position + 4, true)
      if (position + 8 + length > view.byteLength) break
      if (ascii(view, position, 4) === 'EXIF') return payload(view, position + 8, length)
      position += 8 + length + length % 2
    }
  }

  return {}
}
