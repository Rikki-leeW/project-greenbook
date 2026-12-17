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
    if (!name.startsWith('.')) return require(name)
    const base = path.resolve(path.dirname(file), name)
    const match = ['', '.ts', '.tsx'].map(ext => base + ext).find(candidate => fs.existsSync(candidate))
    if (!match) throw Error('Cannot resolve ' + name)
    return load(match)
  }, m, m.exports)
  return m.exports
}
const { assessPlantingCandidates, describePlantingPlace } = load('src/utils/placePlanting.ts')
const { climates, months, sowingRows, windowMonths } = load('src/data/sowingWindows.ts')
const PlacePlantingAdvice = load('src/components/knowledge/PlacePlantingAdvice.tsx').default
const zone = climates.indexOf('Subtropical')
const december = months[11]
const garden = { plantStories: [], harvests: [] }
const entries = sowingRows.map(([name, category, ...windows]) => ({
  name: name === 'Potatoes' ? 'Potato' : name === 'Cress' ? 'Garden cress' : name,
  aliases: [name], category, windows,
})).filter(e => windowMonths(e.windows[zone] ?? '').includes(december))
const bed = { id: 'laundry', name: 'Laundry bed', kind: 'garden-bed' }
const compare = (pattern, hours, extra = {}) => assessPlantingCandidates(entries,
  describePlantingPlace({ ...bed, ...extra, plantingConditions: { directSun: pattern, directSunHours: hours } }, garden), zone, december)
const morning = compare('morning', 5)
const afternoon = compare('afternoon', 5)
assert.equal(morning.assessed + morning.notAssessed, entries.length)
assert.ok(morning.notAssessed > 0)
const get = (r, name) => r.choices.find(c => c.entry.name.toLowerCase() === name)
assert.ok(get(morning, 'lettuce').score > get(afternoon, 'lettuce').score)
assert.ok(get(afternoon, 'lettuce').checks.some(c => c.includes('hot in the afternoon')))
assert.equal(get(morning, 'broccoli'), undefined)
assert.ok(get(compare('morning'), 'lettuce').checks.some(c => c.includes('roughly how many hours')))
assert.equal(get(compare('none'), 'lettuce'), undefined)
const small = describePlantingPlace({ id: 'pot', kind: 'pot', sunlight: 'full-sun', plantingConditions: { space: 'compact' } }, garden)
const grown = assessPlantingCandidates(entries, small, zone, december)
assert.equal(get(grown, 'pumpkin'), undefined)
const blocked = describePlantingPlace({ ...bed, sunlight: 'part-sun' }, garden, { room: 'occupied' })
assert.equal(assessPlantingCandidates(entries, blocked, zone, december).choices.length, 0)
const fixture = {
  spot: describePlantingPlace({ ...bed, sunlight: 'part-sun' }, garden), answers: {}, choices: [],
  totalChoices: 0, assessedCount: 0, notAssessedCount: 3, onAnswers(){}, onSavePlace(){},
  onPlan(){}, onChoose(){}, onMore(){}, onIncludeLater(){}, onFollow(){}, onExplore(){},
}
const markup = renderToStaticMarkup(React.createElement(PlacePlantingAdvice, fixture))
assert.match(markup, /No place-specific assessment is available/)
assert.doesNotMatch(markup, /No assessed matches/)
console.log('Place planting checks passed: coverage, December timing, morning and afternoon sun, unknown hours, deep shade, compact containers, occupied beds and the not-assessed message.')
