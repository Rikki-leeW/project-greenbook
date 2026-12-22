const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
function load(path, imports = {}) {
  const {outputText} = ts.transpileModule(fs.readFileSync(path, 'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  })
  const context = { exports:{}, require:name=>imports[name] ?? {}, console, Promise }
  vm.runInNewContext(outputText, context)
  return context.exports
}
const date = load('src/utils/recordDate.ts')
const fill = load('src/utils/compostFill.ts', {'./recordDate':date})
const storage = load('src/services/storage.ts', {'../utils/compostFill':fill})
const backup = load('src/services/backup.ts', {'./storage':storage,'../utils/recordDate':date})
const copy = value=>JSON.parse(JSON.stringify(value))
const oldBatch = {id:'first',setupId:'bin',started:'2026-12-01',materials:'Leaves',sealed:'2026-12-20'}
const oldRecords = {setups:[{id:'bin',name:'Bin',method:'Bin',location:'Outside',continuous:false}],
  batches:[oldBatch],entries:[{id:'log',batchId:'first',date:'2026-12-08',kind:'addition',note:'Original'}],transfers:[],applications:[]}
const garden = {plantStories:[],growingPlaces:[],growingSpaces:[],growingSetups:[],ingredients:[],products:[],purchases:[],
  costAllocations:[],harvests:[],events:[],plans:[],savedComparisons:[],compost:oldRecords}
assert.equal(fill.normalizeCompostFillEstimates(oldRecords),oldRecords)
assert.equal(fill.getCompostFillEstimate(oldBatch),undefined)
assert.deepEqual(copy(backup.parseGardenBackup(JSON.stringify(backup.createGardenBackup(garden))).gardenData.compost),oldRecords)
for (const percent of [0,1,74,100]) {
  const updated = fill.withCompostFillEstimate(oldBatch,{percent,recordedOn:'2028-02-29'})
  const next = {...garden,compost:{...oldRecords,batches:[updated]}}
  const restored = backup.parseGardenBackup(JSON.stringify(backup.createGardenBackup(next))).gardenData.compost
  assert.deepEqual(copy(fill.getCompostFillEstimate(restored.batches[0])),{percent,recordedOn:'2028-02-29'})
  assert.deepEqual(copy(restored.entries),oldRecords.entries)
  assert.deepEqual(copy(fill.withCompostFillEstimate(restored.batches[0])),oldBatch)
  assert.equal(updated.sealed,oldBatch.sealed)
}
for (const [percent,date] of [[-1,'2026-12-22'],[101,'2026-12-22'],[15.5,'2026-12-22'],
  ['75','2026-12-22'],[NaN,'2026-12-22'],[null,'2026-12-22'],[30,'2026-02-30'],[30,'2026-2-1'],
  [30,'2026-12-22T00:00:00Z'],[30,'0000-12-22'],[30,undefined],[undefined,'2026-12-22']]) {
  const bad = {...oldBatch,fillLevelPercent:percent,fillLevelRecordedOn:date}
  assert.equal(fill.getCompostFillEstimate(bad),undefined)
  const raw = backup.createGardenBackup(garden)
  raw.gardenData.compost = {...oldRecords,batches:[bad]}
  assert.deepEqual(copy(backup.parseGardenBackup(JSON.stringify(raw)).gardenData.compost),oldRecords)
  assert.throws(()=>fill.withCompostFillEstimate(oldBatch,{percent,recordedOn:date}),/whole percentage/)
}
console.log('Compost fullness: optional old records, strict percent/date pair, explicit 0 and 100, malformed import, backup roundtrip and clear without losing history.')
