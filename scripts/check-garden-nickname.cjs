const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

const source = fs.readFileSync('src/utils/gardenNickname.ts', 'utf8')
const m = { exports: {} }
new Function('exports', ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(m.exports)
const { normalizeGardenNickname, persistGardenNickname, readGardenNickname } = m.exports

assert.equal(normalizeGardenNickname('  Rikki   Lee  '), 'Rikki Lee')
assert.equal(normalizeGardenNickname('\u202etest\u0000 name'), 'test name')
assert.equal(normalizeGardenNickname('👩‍🌾'.repeat(30)), '👩‍🌾'.repeat(28))
assert.equal(normalizeGardenNickname('<Fern>'), '<Fern>')
assert.equal(normalizeGardenNickname('  '), '')
assert.equal(readGardenNickname(), '')
assert.equal(persistGardenNickname('Fern'), false)
const preferences = new Map()
global.localStorage = {
  getItem: key => preferences.get(key) ?? null,
  setItem: (key, value) => preferences.set(key, value),
  removeItem: key => preferences.delete(key),
}
assert.equal(persistGardenNickname('  Fern  '), true)
assert.equal(readGardenNickname(), 'Fern')
assert.equal(preferences.size, 1)
assert.equal(persistGardenNickname('  '), true)
assert.equal(readGardenNickname(), '')
assert.equal(preferences.size, 0)
delete global.localStorage
console.log('Optional nickname trimming, Unicode and legacy local storage, storage failure, and removal passed.')

;(async () => {
  const vm = require('node:vm')
  let stored = { gardenData:{ harvests:[{id:'keep-latest'}], gardenNotes:[{id:'keep-note'}] } }
  let refuse = false
  const db = { transaction:async (_mode,_table,fn) => fn(), gardenSnapshots:{get:async () => structuredClone(stored)} }
  const mocks = {
    './sprigDatabase':{sprigDatabase:db,writeGardenToDatabase:async garden => {
      if (refuse) throw Error('Fixture disk failure')
      stored = { gardenData:structuredClone(garden) }
    }},
    '../utils/gardenNickname':m.exports,
  }
  const javascript = ts.transpileModule(fs.readFileSync('src/services/storage.ts','utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText
  const context = {exports:{},require:key => mocks[key] ?? {},console:{error(){}},setTimeout,clearTimeout}
  vm.runInNewContext(javascript,context)
  const save = context.exports.saveGardenNickname
  assert.equal(await save('  Rikki  '),true)
  assert.equal(stored.gardenData.gardenerNickname.value,'Rikki')
  assert.equal(stored.gardenData.harvests[0].id,'keep-latest')
  assert.equal(await save('stale edit'),false,'stale expected preference cannot overwrite actual saved name')
  const expected = stored.gardenData.gardenerNickname
  refuse = true
  assert.equal(await save('',expected),false)
  assert.equal(stored.gardenData.gardenerNickname.value,'Rikki')
  refuse = false
  assert.equal(await save('',expected),true)
  assert.equal(stored.gardenData.gardenerNickname.value,'')
  assert.equal(stored.gardenData.gardenerNickname.kind,'explicit')
  assert.equal(stored.gardenData.gardenNotes[0].id,'keep-note')
  console.log('Nickname DB save updates only the new name, rejects stale or failed writes, and persists empty intent.')
})().catch(error => {console.error(error);process.exitCode=1})
