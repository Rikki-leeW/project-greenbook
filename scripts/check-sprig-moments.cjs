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

const { getSprigContextMoment, readSprigContextMemory, resolveSprigContextMoment } = load('src/utils/sprigMoments.ts')
const date = '2026-12-21'
const plan = { id: 'plan1', title: 'Sow dwarf beans', status: 'planned', date }
const trial = { id: 'trial1', title: 'Two soil mixes', status: 'active', expectedFinishDate: '2026-12-18' }
const compost = { setups: [{ id: 'setup1', name: 'Tumbler' }], batches: [{ id: 'batch1', setupId: 'setup1', finished: '2026-12-18' }], applications: [] }
const records = { plans: [plan], gardenTrials: [trial], compost }
const at = (data = {}, memory = { seen: [] }, nowTime = now, localDate = date) =>
  getSprigContextMoment({ plans: [], gardenTrials: [], ...data }, memory, localDate, nowTime)
assert.equal(at(), undefined)
assert.match(at(records).line, /Sow dwarf beans/)
assert.equal(at(records).kind, 'plan')
assert.equal(at(records).targetId, 'plan1')
assert.equal(at(records).date, date)
assert.equal(at({ plans: [{ ...plan, date: '2026-12-24' }] }).kind, 'plan')
assert.equal(at({ plans: [{ ...plan, date: '2026-12-25' }] }), undefined)
assert.equal(at({ plans: [{ ...plan, date: '2026-12-20' }] }), undefined)
assert.equal(at({ plans: [{ ...plan, date: '2026-02-30' }] }, undefined, now, '2026-03-01'), undefined)
assert.equal(at({ plans: [{ ...plan, status: 'recorded' }, { ...plan, status: 'not-done' }] }), undefined)
assert.equal(at({ ...records, plans: [] }).targetId, 'trial1')
assert.equal(at({ gardenTrials: [{ ...trial, observations: [{ date: date }] }] }), undefined)
assert.equal(at({ gardenTrials: [{ ...trial, expectedFinishDate: '2026-12-22' }] }), undefined)
assert.equal(at({ gardenTrials: [{ ...trial, expectedFinishDate: undefined }] }), undefined)
assert.equal(at({ gardenTrials: [{ ...trial, status: 'completed' }, { ...trial, status: 'set-aside' }] }), undefined)
assert.equal(at({ compost }).kind, 'compost')
assert.equal(at({ compost: { ...compost, applications: [{ batchId: 'old', date: '2026-12-20' }] } }), undefined)
assert.equal(at({ compost: { ...compost, applications: [{ batchId: 'batch1', date: '2026-01-01' }] } }), undefined)
assert.equal(at({ compost: { ...compost, applications: [{ batchId: 'old', date: '2026-01-01' }] } }).kind, 'compost')
assert.equal(at({ compost: { ...compost, batches: [{ ...compost.batches[0], emptied: date }] } }), undefined)
assert.equal(at({ compost: { ...compost, batches: [{ ...compost.batches[0], finished: '2026-10-25' }] } }), undefined)
assert.equal(at(records, { seen: [at(records).id] }).kind, 'trial')
const memory = resolveSprigContextMoment({ seen: [] }, at(records).id, now)
assert.equal(at(records, memory, now + 6 * 86400000), undefined)
assert.equal(at(records, memory, now + 7 * 86400000).kind, 'trial')
global.localStorage = { value: '', setItem(_, value) { this.value = value }, getItem() { return this.value } }
resolveSprigContextMoment({ seen: [] }, 'plan:demo', now)
assert.deepEqual(readSprigContextMemory(), { lastResolved: now, seen: ['plan:demo'] })
localStorage.value = 'null'
assert.deepEqual(readSprigContextMemory().seen, [])
delete global.localStorage
console.log('A single local Sprig plan/trial/compost moment honors saved evidence, timeframe, recency, dismissals, and cross-type cooldown.')

const { getSprigSetbackMoment, poorHarvestLine } = load('src/utils/sprigMoments.ts')
const observation = { id: 'obs1', type: 'observation', title: 'Spotted aphids on new growth', date, plantStoryIds: ['plant1'] }
const treatment = { id: 't1', type: 'treated', title: 'Treatment log', treatmentReason: 'Aphids', date: '2026-12-20', plantStoryIds: ['plant1'] }
const setback = (data = {}, memory = { seen: [] }, target) =>
  getSprigSetbackMoment({ plantStories: [], events: [], harvests: [], ...data }, memory, date, target, now)
assert.equal(setback({ harvests: [harvest('small', { measurementAmount: 1 })] }), undefined)
const poor = harvest('poor', { quality: 'poor', cropDescription: 'Volunteer potato' })
assert.equal(setback({ harvests: [poor] }).targetId, 'poor')
assert.match(sprigHarvestLine(poor), /didn’t turn out/)
assert.doesNotMatch(sprigHarvestLine(poor), /Not bad|Look at that/)
assert.match(poorHarvestLine({ ...poor, plantOutcome: 'more-expected' }), /next picking/)
assert.equal(find([first, { ...second, quality: 'poor' }]), undefined)
assert.equal(setback({ harvests: [{ ...poor, date: '2026-12-12' }] }), undefined)
assert.equal(setback({ harvests: [{ ...poor, date: '2026-12-22' }] }), undefined)
assert.match(setback({ events: [observation] }).line, /live pests or fresh damage/)
assert.match(setback({ events: [observation, treatment] }).line, /logged a treatment/)
assert.doesNotMatch(setback({ events: [observation, { ...treatment, plantStoryIds: ['different-plant'] }] }).line, /logged a treatment/)
assert.doesNotMatch(setback({ events: [observation, { ...treatment, treatmentReason: 'spider mites' }] }).line, /logged a treatment/)
assert.doesNotMatch(setback({ events: [observation, { ...treatment, date: '2026-12-22' }] }).line, /logged a treatment/)
assert.match(setback({ events: [treatment] }).line, /product label/)
assert.equal(setback({ events: [{ ...treatment, treatmentReason: 'Just in case, to prevent aphids' }] }), undefined)
for (const title of ['No aphids today', 'Could be aphids?', 'Maybe aphids', 'A guide to aphids', 'Aphids on leaves?', 'Aphids not found']) {
  assert.equal(setback({ events: [{ ...observation, title }] }), undefined, title)
}
assert.equal(setback({ events: [{ ...observation, type: 'note' }] }).kind, 'garden-event')
const quickNote = { id: 'n1', kind: 'observation', body: 'Saw aphids on lettuce' }
assert.equal(setback({ gardenNotes: [quickNote] }), undefined)
assert.equal(setback({ gardenNotes: [quickNote] }, undefined, { kind: 'garden-note', targetId: 'n1' }).kind, 'garden-note')
assert.equal(setback({ gardenNotes: [{ ...quickNote, noteDate: date }] }).kind, 'garden-note')
assert.equal(setback({ gardenNotes: [{ ...quickNote, noteDate: date, importSource: { batchId: 'im1' } }] }), undefined)
assert.equal(setback({ events: [{ ...observation, title: 'Aphids on the underside' }] }).kind, 'garden-event')
assert.equal(setback({ events: [observation] }, { seen: ['garden-event:obs1'] }), undefined)
assert.equal(setback({ events: [observation] }, { seen: [], lastResolved: now }), undefined)
assert.equal(setback({ events: [observation, treatment] }, undefined, { kind: 'garden-event', targetId: 't1' }).targetId, 't1')
const lost = { id: 'plant1', status: 'failed', completedAt: date }
assert.equal(setback({ plantStories: [lost] }).kind, 'plant-loss')
const lineage = { id: 'lin', sourcePlantStoryId: 'plant1', date, allocations: [{ outcome: 'failed', quantity: 1 }] }
assert.equal(setback({ plantStories: [lost], plantStoryLineageEvents: [lineage] }).id, 'plant-loss:lin')
assert.equal(setback({ plantStories: [{ ...lost, isArchived: true }], plantStoryLineageEvents: [lineage] }), undefined)
console.log('Setbacks: explicit poor ratings and losses, cautious positive pest observations, only matched recorded treatment, date limits and repeat guard passed.')

const wateringDay='2026-12-22'
const wateringCheck={id:'water-demo',title:'Check whether to water',kind:'other',customKindLabel:'Watering check',status:'planned',date:wateringDay,plantStoryIds:['demo']}
const wateringContext=(plan=wateringCheck,memory={seen:[]},demo={plantName:'Tomato',variety:'Roma',id:'demo'}) => getSprigContextMoment({plans:[plan],plantStories:[demo]},memory,wateringDay)
let watering=wateringContext()
assert.equal(watering.kind,'watering-check')
assert.equal(watering.actionLabel,'Check watering')
assert.match(watering.line,/Roma Tomato.*due today.*Might be thirsty.*feel the soil/)
assert.match(wateringContext({...wateringCheck,date:'2026-12-20'}).line,/overdue/)
assert.equal(wateringContext({...wateringCheck,date:'2026-12-01'}),undefined)
assert.equal(wateringContext({...wateringCheck,date:'2026-12-23'}),undefined)
assert.equal(wateringContext({...wateringCheck,status:'recorded'}),undefined)
assert.equal(wateringContext({...wateringCheck,status:'not-done'}),undefined)
assert.equal(wateringContext(wateringCheck,{seen:[watering.id]}),undefined)
assert.equal(wateringContext(wateringCheck,{seen:[watering.id],lastResolved:Date.now()}),undefined)
assert.doesNotMatch(wateringContext(wateringCheck,{seen:[]},{id:'demo',isArchived:true,plantName:'Tomato'}).line,/Tomato|thirsty/)
console.log('Watering moments: exact due plan, actual plant, no future or completed, one-time dismissal and no guessed watering.')
