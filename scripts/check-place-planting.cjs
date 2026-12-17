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

const { canonicalCropKey, cropFamilyFor, cropIdentityOptions, cropMatchesQuery, sameCrop } = load('src/data/cropIdentity.ts')
const { plantingPlanFor } = load('src/data/cropPlantingPlans.ts')
const { cropCare, plantingCompanion, growingFamily } = load('src/utils/placePlanting.ts')
for (const name of ['Sebago', 'Dutch Cream', 'Red Lady potato', 'Russet Burbank potato']) {
  assert.equal(cropFamilyFor(name), 'nightshade', name)
  assert.ok(cropMatchesQuery(['Potato'], name), name)
  assert.deepEqual(plantingPlanFor(name)?.alongside, plantingPlanFor('Potato').alongside, name)
  assert.ok(cropCare(name).source.endsWith('/growing-potatoes'), name)
}
assert.equal(growingFamily('Red Lady papaya'), undefined)
assert.equal(canonicalCropKey('Red Lady'), undefined)
assert.deepEqual([...cropIdentityOptions('Red Lady')], ['potato', 'papaya'])
assert.equal(plantingPlanFor('Red Lady'), undefined)
assert.equal(plantingCompanion('Red Lady', small).title, 'No verified companion pairing for this crop yet')
assert.ok(cropMatchesQuery(['Potato'], 'Red Lady') && cropMatchesQuery(['Papaya'], 'Red Lady'))
assert.equal(cropMatchesQuery(['Potato'], 'sweet potato'), false)
assert.equal(growingFamily('Sweet potato'), 'morning glory')
assert.equal(growingFamily('Spring onions'), 'allium')
assert.equal(growingFamily('Rocket'), 'brassica')
assert.ok(sameCrop('Snow pea', 'Garden peas'))
const tomato = plantingCompanion('Roma tomato', small)
const peas = plantingCompanion('Snow pea', small)
assert.match(tomato.title, /Tomato with basil/)
assert.match(peas.title, /Companions for peas/)
assert.notEqual(tomato.text, peas.text)
const Companion = load('src/components/knowledge/PlantingCompanions.tsx').default
const renderCompanion = plant => renderToStaticMarkup(React.createElement(Companion,{plant,spot:small,initialTopic:'pair',onTrial(){},onNext(){}}))
assert.match(renderCompanion('Broccoli'), /Alyssum near brassicas/)
assert.match(renderCompanion('Snow peas'), /Companions for peas/)
assert.doesNotMatch(renderCompanion('Snow peas'), /Alyssum near brassicas/)
console.log('Crop identity checks passed: varieties across search, companions and rotation; ambiguous names; and no stale broccoli advice.')
