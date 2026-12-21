const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const cache = new Map()
function load(file) {
  file = path.resolve(file)
  if (cache.has(file)) return cache.get(file).exports
  const m = { exports: {} }
  cache.set(file, m)
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  new Function('require', 'module', 'exports', code)(name => {
    if (name.endsWith('.css')) return {}
    if (name.endsWith(".png") || name.endsWith(".webp")) return "/sprig-test.png"
    if (!name.startsWith('.')) return require(name)
    const base = path.resolve(path.dirname(file), name)
    const match = ['', '.ts', '.tsx'].map(ext => base + ext).find(candidate => fs.existsSync(candidate))
    if (!match) throw Error('Cannot resolve ' + name)
    return load(match)
  }, m, m.exports)
  return m.exports
}
const { getSprigDiscovery, getSprigGalleryTip, sprigHarvestLine } = load('src/utils/sprigMoments.ts')
const now = Date.parse('2026-12-21T05:00:00Z')
const garden = (extra = {}) => ({ plantStories: [], harvests: [], gardenNotes: [], galleryPhotos: [], ...extra })
const harvest = (id, extra = {}) => ({
  id, cropDescription: 'Potato', plantStoryIds: [], date: '2026-12-20', createdAt: '2026-12-20T02:00:00Z',
  measurementAmount: 1.4, measurementUnit: 'kilogram', ...extra,
})
const first = harvest('a', { cropDescription: 'Volunteer potatoes' })
const second = harvest('b', { cropDescription: 'Red Lady potato', measurementAmount: 950, measurementUnit: 'gram' })
const find = (harvests, seen = new Set()) => getSprigDiscovery(garden({ harvests }), seen, now)
const pair = find([first, second])
assert.equal(pair.first.quantities.display, '1.4 kg')
assert.equal(pair.second.quantities.display, '950 g')
assert.match(pair.line, /volunteer potato/)
assert.deepEqual(pair.insight.evidence.map(item => item.recordId), ['a', 'b'])
assert.match(pair.insight.reasoning, /not whole-season yields/)
assert.equal(find([first, second], new Set([pair.insight.id])), undefined)
assert.equal(find([first]), undefined)
assert.equal(find([first, { ...second, cropDescription: 'Red Lady' }]), undefined)
assert.equal(find([first, { ...second, cropDescription: 'Sweet potato' }]), undefined)
assert.equal(find([first, { ...second, measurementAmount: 1400 }]), undefined)
assert.equal(find([first, { ...second, measurementUnit: 'handful' }]), undefined)
assert.equal(find([first, { ...second, measurementUnit: 'toString' }]), undefined)
assert.equal(find([first, { ...second, plantStoryIds: ['one', 'two'] }]), undefined)
assert.equal(find([first, { ...second, date: '2030-01-01' }]), undefined)
assert.equal(find([first, { ...second, harvestType: 'secondary' }]), undefined)
assert.equal(find([{ ...first, createdAt: '2026-01-01' }, { ...second, createdAt: '2026-01-01' }]), undefined)
assert.match(sprigHarvestLine(first), /didn’t plant/)
assert.match(sprigHarvestLine(second), /950 g/)
assert.doesNotMatch(sprigHarvestLine(second), /didn’t plant/)

const photo = { id: 'photo1', photoUrl: 'photo1', createdAt: '2026-12-09' }
const notes = (...notes) => getSprigGalleryTip(garden({ gardenNotes: notes, galleryPhotos: [photo] }), now)
assert.match(notes().line, /Did you know/)
assert.match(notes({ kind: 'observation', createdAt: '2026-05-01' }).line, /little reminder/)
assert.equal(notes({ kind: 'observation', createdAt: '2026-12-18' }), undefined)
assert.equal(notes({ kind: 'observation', updatedAt: '2026-12-18', createdAt: '2026-05-01' }), undefined)
assert.equal(notes({ createdAt: '2026-05-01', photoUrls: ['photo1'] }), undefined)
assert.equal(getSprigGalleryTip(garden({ galleryPhotos: [{ ...photo, relationships: [{ targetId: 'something' }] }] }), now), undefined)
assert.equal(getSprigGalleryTip(garden(), now), undefined)

const moment = load('src/components/sprig/SprigMoment.tsx').default
const render = (mood, props = {}) => renderToStaticMarkup(React.createElement(moment, {
  mood, line: 'Hello!', onDismiss() {}, ...props,
}))
assert.match(render('curious'), /viewBox="0 95 510 840"/)
assert.match(render('celebrate', { potatoBasket: true }), /viewBox="513 95 505 840"/)
assert.doesNotMatch(render('celebrate'), /viewBox="513 95 505 840"/)
assert.match(render('peek'), /viewBox="1025 125 511 810"/)
assert.doesNotMatch(render('celebrate'), /Compare harvests/)
console.log('Sprig comparison evidence, ambiguity and units, new/lapsed/recent feature eligibility, asset fallbacks and distinctive poses passed.')
