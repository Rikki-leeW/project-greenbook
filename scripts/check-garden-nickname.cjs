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
console.log('Optional nickname trimming, Unicode and local-only storage, storage failure, and removal passed.')
