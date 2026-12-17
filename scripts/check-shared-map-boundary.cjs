const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const file = path.join(__dirname, '../src/data/sharedMapBoundary.ts')
const exported = { exports: {} }
new Function('module', 'exports', ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(exported, exported.exports)

const { boundaryForMap, boundaryForLayout, layoutBoundaryPatch, mapBoundaryPatch } = exported.exports
const detail = { shape: 'triangle' }
const footprint = { shape: 'round', width: 31, height: 17 }
const place = { layoutBoundary: detail, mapFootprint: footprint, mapPosition: { x: 74, y: 19 }, layoutMarkers: [{ id: 'row' }], layoutStrokes: [{ id: 'path' }] }
assert.equal(boundaryForMap(place), footprint)
assert.equal(boundaryForLayout(place), detail)
assert.equal(boundaryForMap({ layoutBoundary: detail }).outline.length, 3)
assert.equal(boundaryForLayout({ mapFootprint: footprint }).points.length, 32)
assert.equal(boundaryForMap({}), undefined)
assert.equal(boundaryForLayout({}), undefined)
const polygon = { shape: 'custom', points: [{ x: 20, y: 20 }, { x: 85, y: 25 }, { x: 71, y: 80 }, { x: 33, y: 50 }] }
const editedDetail = { ...place, ...layoutBoundaryPatch(place, polygon) }
assert.deepEqual(editedDetail.layoutBoundary, polygon)
assert.deepEqual(editedDetail.mapFootprint.outline, polygon.points)
assert.equal(editedDetail.mapFootprint.width, footprint.width)
assert.equal(editedDetail.mapFootprint.height, footprint.height)
assert.equal(editedDetail.mapPosition, place.mapPosition)
assert.equal(editedDetail.layoutMarkers, place.layoutMarkers)
assert.equal(editedDetail.layoutStrokes, place.layoutStrokes)
assert.deepEqual(mapBoundaryPatch(editedDetail.mapFootprint).layoutBoundary, polygon)
assert.notEqual(mapBoundaryPatch(editedDetail.mapFootprint).layoutBoundary.points, polygon.points)
assert.deepEqual(mapBoundaryPatch(undefined), { mapFootprint: undefined, layoutBoundary: undefined })
console.log('Shared map boundary checks passed.')
