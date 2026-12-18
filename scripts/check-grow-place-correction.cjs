const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
const source = fs.readFileSync('src/utils/growingHistoryCorrection.ts', 'utf8')
const {outputText} = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS}})
const sandbox = {exports:{}}
vm.runInNewContext(outputText,sandbox)
const {correctRecordedPlace} = sandbox.exports
const first={id:'old',startedDate:'2026-09-04',endedDate:'2026-09-09',growingPlaceId:'bag',notes:'Keep these notes',growingSetupId:'starter'}
const now={id:'now',startedDate:'2026-09-09',growingPlaceId:'inside'}
const plant={id:'story',currentGrowingPlaceId:'inside',previousGrowingPlaceIds:['bag','another'],growingHistory:[first,now],photoUrls:['photo']}
const copy = value => JSON.parse(JSON.stringify(value))
const fixed=correctRecordedPlace(plant,'old','inside')
assert.equal(fixed.currentGrowingPlaceId,'inside')
assert.deepEqual(copy(fixed.previousGrowingPlaceIds),['another'])
assert.deepEqual(copy(fixed.growingHistory[0]),{...first,growingPlaceId:'inside'})
assert.equal(fixed.growingHistory[1],now)
assert.equal(fixed.photoUrls,plant.photoUrls)
assert.equal(plant.growingHistory[0].growingPlaceId,'bag')
assert.equal(correctRecordedPlace(plant,'now','other'),undefined)
assert.equal(correctRecordedPlace({...plant,growingHistory:[{...first,gardenEventId:'journal'},now]},'old','inside'),undefined)
const another=correctRecordedPlace({...plant,growingHistory:[first,{...first,id:'second'},now]},'old')
assert.ok(another.previousGrowingPlaceIds.includes('bag'))
assert.equal(another.growingHistory[0].growingPlaceId,undefined)
assert.equal(another.growingHistory[1].growingPlaceId,'bag')
console.log('Recorded place correction preserves evidence and current or Journal-based locations, and only removes an unused reference.')
