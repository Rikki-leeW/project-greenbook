const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const cache = new Map()
function load(name) {
  const resolved = path.resolve(name)
  if (cache.has(resolved)) return cache.get(resolved).exports
  const mod = { exports: {} }
  cache.set(resolved, mod)
  const compiled = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  new Function('require','module','exports',compiled)(child=>{
    if (!child.startsWith('.')) return require(child)
    const base = path.resolve(path.dirname(resolved), child)
    const next = ['', '.ts', '.tsx'].map(ext => base + ext).find(file => fs.existsSync(file) && fs.statSync(file).isFile())
    if (!next) throw Error('Missing dependency ' + child)
    return load(next)
  },mod,mod.exports)
  return mod.exports
}
const { getTodayWidget, cleanTodayWidgets, moveTodayWidget, readTodayWidgets, saveTodayWidgets, formatKnownWeight } = load('src/utils/todayWidgets.ts')
const { getCurrentSowingGroups } = load('src/data/sowingGuideCatalog.ts')
const now = new Date(2026,11,29,23,30)
const garden = { plans: [], harvests: [], gardenTrials: [] }
const widget = (id, extra = {}, climate = 'Subtropical', date = now) => getTodayWidget(id, { ...garden, ...extra }, date, climate)
assert.equal(widget('sowing').value, String(getCurrentSowingGroups('Subtropical','Dec').length))
assert(Number(widget('sowing').value) > 15)
assert.notEqual(widget('sowing', {}, 'Cool').value, widget('sowing', {}, 'Subtropical').value)
assert.equal(widget('sowing', {}, '').unit, 'Choose your climate')
assert.equal(widget('sowing', {}, 'Mars').value, '—')
assert.equal(widget('sowing', { weatherLocation: { label: 'Vancouver', countryCode: 'CA' } }).unit, 'Local dates unavailable')
assert.equal(widget('sowing', { weatherLocation: { label: 'unknown saved locality' } }).value, '—')
assert.equal(widget('sowing', { weatherLocation: { label: 'Approximate device location' } }).value,widget('sowing').value)
assert.match(widget('sowing').anchor, /dashboard/)
assert.equal(new Set(getCurrentSowingGroups('Subtropical','Dec').map(entry => entry.name.toLowerCase())).size, Number(widget('sowing').value))
const plans = [
  { date:'2026-12-28', status:'planned' }, { date:'2026-12-29', status:'planned' },
  { date:'2027-01-04', status:'planned' }, { date:'2027-01-05', status:'planned' },
  { date:'2027-01-01', status:'not-done' }, { date:'2026-12-30', status:'recorded' }, { date:'2026-02-31', status:'planned' },
]
assert.equal(widget('plans',{plans}).value,'2')
assert.equal(widget('plans').value,'0')
const read = (amount,unit,date='2026-12-10')=>({date,measurementAmount:amount,measurementUnit:unit})
const harvests = [
  read(850,'gram'),read(1.25,'kilogram'),read(40,'litre'),read(undefined,undefined),read(99,'basket'),
  read(5,'gram','2026-11-20'),read(5,'gram','2026-12-30'),read(5,'gram','2026-12-32'),
]
assert.deepEqual(widget('harvest',{ harvests }), { value:'5', unit:'harvests recorded', detail:'2.1 kg known weight · 2 of 5 weighed' })
assert.equal(widget('harvest',{harvests:[read(42,'litre'),read(100,'millilitre'),read(-2,'gram')]}).detail,'No total weight available.')
assert.equal(widget('harvest',{harvests:[read(0,'gram')]}).detail,'0 g known weight')
assert.match(widget('harvest').detail,/Nothing logged in December/)
assert.equal(widget('harvest',{harvests},'Subtropical',new Date(2027,0,1)).value,'0')
assert.equal(formatKnownWeight(62.49),'62.49 g')
assert.equal(widget('trials',{gardenTrials:[{status:'active'},{status:'active'},{status:'completed'},{status:'set-aside'},{}]}).value,'2')
assert.deepEqual(cleanTodayWidgets(['trials','bogus','sowing','trials',false,'plans']),['trials','sowing','plans'])
assert.deepEqual(moveTodayWidget(['trials','sowing','plans'],'plans',-1),['trials','plans','sowing'])
assert.deepEqual(moveTodayWidget(['trials','sowing','plans'],'trials',-1),['trials','sowing','plans'])
const defaultWidgets = ['sowing','plans','harvest','trials']
assert.deepEqual(readTodayWidgets(),defaultWidgets)
const preferences = new Map()
global.localStorage = { getItem:key=>preferences.get(key), setItem:(key,value)=>preferences.set(key,value) }
assert.deepEqual(readTodayWidgets(),defaultWidgets)
assert.equal(preferences.size,0)
assert(saveTodayWidgets(['harvest','plans']))
assert.deepEqual(readTodayWidgets(),['harvest','plans'])
assert(saveTodayWidgets([]))
assert.deepEqual(readTodayWidgets(),[])
assert.equal(preferences.size,1)
delete global.localStorage
console.log('Dashboard widget checks passed: exact sowing catalogue/regions, local seven-day window, measured-only weight, explicit active trials, order, four fresh defaults, explicit empty and device storage.')
