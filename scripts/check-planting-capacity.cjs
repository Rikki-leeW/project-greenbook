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

const { capacityFromMeasurements, spacingForCrop } = load('src/utils/plantingCapacity.ts')
const PlantingCapacity = load('src/components/knowledge/PlantingCapacity.tsx').default
const lettuce = spacingForCrop({ name: 'Lettuce' })
const peas = spacingForCrop({ name: 'Snow peas' })
assert.equal(lettuce.maxCm, 30)
assert.equal(peas.maxCm, 10)
assert.equal(spacingForCrop({ name: 'Potatoes' }).maxCm, 40)
assert.equal(spacingForCrop({ name: 'Red Lady' }), undefined)
assert.equal(spacingForCrop({ name: 'Unlisted crop' }), undefined)
assert.equal(capacityFromMeasurements(lettuce, { length: 120, width: 90 }, 'bed').count, 12)
assert.equal(capacityFromMeasurements(lettuce, { length: 25, width: 90 }, 'bed').count, 0)
assert.equal(capacityFromMeasurements(lettuce, { length: Infinity, width: 90 }, 'bed').count, undefined)
assert.equal(capacityFromMeasurements(lettuce, { length: 120 }, 'bed').count, undefined)
const oneRow = capacityFromMeasurements(peas, { length: 120, width: 500 }, 'bed')
assert.equal(oneRow.count, 12)
assert.equal(oneRow.model, 'one-row')
const round60 = capacityFromMeasurements(lettuce, { diameter: 60, depth: 30 }, 'container')
assert.equal(round60.model, 'round-pot')
assert.equal(round60.count, 2)
assert.equal(capacityFromMeasurements(lettuce, { diameter: 75, depth: 30 }, 'container').count, 4)
assert.equal(capacityFromMeasurements(lettuce, { diameter: 25, depth: 30 }, 'container').count, 0)
assert.equal(capacityFromMeasurements(lettuce, { diameter: 60 }, 'container').count, undefined)
assert.equal(capacityFromMeasurements(lettuce, { length: 80, width: 40, depth: 30 }, 'container').count, 2)
assert.equal(capacityFromMeasurements(spacingForCrop({ name: 'Tomato' }), { diameter: 70, depth: 30 }, 'container').count, undefined)
assert.equal(capacityFromMeasurements(spacingForCrop({ name: 'Sweet corn' }), { length: 120, width: 120 }, 'bed').count, undefined)

const render = props => renderToStaticMarkup(React.createElement(PlantingCapacity, { entry: { name: 'Lettuce' }, ...props }))
const actualBed = { id: 'bed', kind: 'garden-bed', name: 'Measured bed', mapDimensionsCm: { length: 120, width: 90 } }
assert.match(render({ place: actualBed }), /About 12 plants in an empty patch/)
const sketchOnly = { ...actualBed, mapDimensionsCm: undefined, mapFootprint: { shape: 'round', width: 60, height: 60 } }
assert.match(render({ place: sketchOnly }), /map sketch size isn.t used/)
assert.doesNotMatch(render({ place: sketchOnly }), /About [\d,]+ plants/)
const deck = { ...actualBed, kind: 'deck', mapDimensionsCm: { length: 9000, width: 6000, depth: 100 } }
for (const props of [{ place: deck }, { place: actualBed, usingAreaContainers: true }]) {
  const group = render(props)
  assert.match(group, /Estimate for one pot or grow bag/)
  assert.match(group, /Inside diameter/)
  assert.doesNotMatch(group, /About [\d,]+ plants/)
}
const realPot = { ...actualBed, kind: 'pot', mapDimensionsCm: { diameter: 60, depth: 30 }, mapFootprint: { shape: 'rectangle', width: 1, height: 1 } }
assert.match(render({ place: realPot }), /About 2 plants by surface spacing/)
assert.match(render({}), /Choose a place with actual measurements/)
console.log('Measured capacity checks passed: bed grid, row-only crops, round and rectangular pots, depth guard, unsupported crops, sketch and mixed-area isolation.')
