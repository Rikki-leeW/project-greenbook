import { useState } from 'react'

type Point = { x: number; y: number }

const pageStyle = /* css */ `
  @page { size: landscape; margin: 12mm; }
  body.gom-printed-map { margin: 0; padding: 1rem; background: #fff; color: #162317; font: 15px system-ui,sans-serif; }
  .gom-paper { max-width: 1100px; margin: auto; }
  .gom-paper h1 { font: 700 1.6rem system-ui,sans-serif; margin: .25rem 0; }
  .gom-paper p { margin: .25rem 0 .6rem; }
  .gom-paper .gom-paper-frame { position: relative; overflow: hidden; border: 1px solid #778473; break-inside: avoid; }
  .gom-paper .field-map, .gom-paper .field-bed { box-sizing: border-box; margin: 0; border-radius: 0;
    box-shadow: none; background: #fbfcf7; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .gom-paper .field-marker, .gom-paper .gom-map-feature-pin { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .gom-paper .field-marker span { opacity: 1 !important; visibility: visible !important; }
  .gom-paper-note { display: flex; align-items: baseline; gap: .7rem; margin-top: .6rem; }
  .gom-paper-note span { display: block; flex: 1; height: .8rem; border-bottom: 1px solid #888; }
  .gom-paper-action { margin-bottom: .8rem; font: inherit; padding: .45rem .8rem; }
  @media print {
    body.gom-printed-map { padding: 0; }
    .gom-paper .gom-paper-action { display: none; }
  }
`

export default function MapPrintButton({ getMap, title, focus, disabled }: {
  getMap: () => HTMLElement | null
  title: string
  focus?: readonly Point[]
  disabled?: boolean
}) {
  const [error, setError] = useState('')
  function openPreview() {
    setError('')
    const board = getMap()
    if (!board || !board.offsetWidth || !board.offsetHeight) return
    const preview = window.open('', '_blank')
    if (!preview) { setError('Allow pop-ups for this app to open the print preview.'); return }
    preview.opener = null
    const doc = preview.document
    doc.documentElement.lang = 'en'
    doc.title = title + ' | Garden of Mine'
    document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style').forEach(source => {
      const copy = doc.importNode(source, true)
      if (source instanceof HTMLLinkElement) (copy as HTMLLinkElement).href = source.href
      doc.head.append(copy)
    })
    const css = doc.createElement('style')
    css.textContent = pageStyle
    doc.head.append(css)
    doc.body.className = 'gom-printed-map'
    const sheet = doc.createElement('main')
    sheet.className = 'gom-paper'
    doc.body.append(sheet)
    const print = doc.createElement('button')
    print.type = 'button'
    print.className = 'gom-paper-action'
    print.textContent = 'Print or save as PDF'
    print.addEventListener('click', () => preview.print())
    const heading = doc.createElement('h1')
    heading.textContent = title
    const date = doc.createElement('p')
    date.textContent = 'Garden of Mine · ' + new Intl.DateTimeFormat(undefined, { dateStyle:'medium' }).format(new Date()) + ' · Garden sketch, not to scale'
    sheet.append(print, heading, date)
    const frame = doc.createElement('div')
    frame.className = 'gom-paper-frame'
    const clone = doc.importNode(board, true)
    clone.removeAttribute('data-action')
    clone.removeAttribute('data-editing')
    clone.setAttribute('data-show-labels','true')
    clone.querySelectorAll('[aria-pressed="true"]').forEach(node => node.removeAttribute('aria-pressed'))
    clone.querySelectorAll('.field-boundary-point,.gom-map-vertex').forEach(node => node.remove())
    clone.querySelectorAll('button').forEach(node => { node.tabIndex = -1 })
    frame.append(clone)
    sheet.append(frame)
    const note = doc.createElement('div')
    note.className = 'gom-paper-note'
    note.append('Garden notes', doc.createElement('span'))
    sheet.append(note)

    const width = board.offsetWidth, height = board.offsetHeight
    const xs = focus?.length ? focus.map(p => p.x) : [0,100]
    const ys = focus?.length ? focus.map(p => p.y) : [0,100]
    const x = Math.max(0, Math.min(...xs) - 7) * width / 100
    const y = Math.max(0, Math.min(...ys) - 7) * height / 100
    const w = Math.max(10, Math.min(100, Math.max(...xs) + 7) * width / 100 - x)
    const h = Math.max(10, Math.min(100, Math.max(...ys) + 7) * height / 100 - y)
    clone.style.position = 'absolute'
    clone.style.inset = 'auto'
    clone.style.left = '0'
    clone.style.top = '0'
    clone.style.width = width + 'px'
    clone.style.height = height + 'px'
    clone.style.minHeight = '0'
    clone.style.transformOrigin = 'top left'
    const layout = () => {
      const scale = Math.min(frame.clientWidth / w, 490 / h)
      frame.style.height = h * scale + 'px'
      clone.style.transform = 'translate(' + ((frame.clientWidth - w * scale) / 2 - x * scale) + 'px,' + (-y * scale) + 'px) scale(' + scale + ')'
    }
    layout()
    preview.addEventListener('resize', layout)
    preview.addEventListener('beforeprint', layout)
    preview.addEventListener('afterprint', layout)
  }

  return <>
    <button type="button" className="field-button" disabled={disabled} onClick={openPreview}>Print map</button>
    {error && <p role="status">{error}</p>}
  </>
}
