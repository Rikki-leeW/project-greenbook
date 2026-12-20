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

const { outlineForPlace, usefulDrawing, safeMapFeatures, propertyAreaId } = load('src/data/gardenMap.ts')
const { fitCamera } = load('src/data/gardenMap.ts')
const GardenMap = load('src/components/knowledge/GrowingPlaceMap.tsx').default
assert.equal(usefulDrawing([{x:1,y:1},{x:2,y:2},{x:3,y:3}], 'area'), false)
assert.equal(usefulDrawing([{x:1,y:1},{x:1,y:1}], 'line'), false)
const shape = [{x:14,y:18},{x:31,y:17},{x:31,y:37},{x:20,y:29}]
const boundary = outlineForPlace(shape)
assert.equal(boundary.mapPosition.x, 22.5)
assert.equal(boundary.mapPosition.y, 27)
assert.equal(boundary.mapFootprint.outline.length, 4)
assert.equal(boundary.mapFootprint.width, 17)
const camera = fitCamera(420,620,420,930)
assert.ok(Math.abs(camera.scale - 2/3) < 0.000001 && Math.abs(camera.x - 70) < 0.000001)
const deck = {id:'deck',name:'Pool deck',kind:'deck',mapAreaId:'lower',sunlight:'part-sun',shelter:'well-sheltered',plantingConditions:{directSun:'morning',directSunHours:4}}
const pot = {id:'pot',name:'Blue pot',kind:'pot',mapParentPlaceId:'deck'}
const layoutGarden = {growingPlaces:[deck,pot],plantStories:[],harvests:[]}
assert.equal(propertyAreaId(pot,layoutGarden.growingPlaces),'lower')
const deckConditions = describePlantingPlace(deck,layoutGarden)
const potConditions = describePlantingPlace(pot,layoutGarden)
assert.equal(deckConditions.containerSurface,true)
assert.equal(potConditions.sunlight,'part-sun')
assert.equal(potConditions.directSun,'morning')
assert.equal(potConditions.shelter,'well-sheltered')
assert.equal(potConditions.ownSun,undefined)
assert.equal(potConditions.ownShelter,undefined)
assert.equal(describePlantingPlace({...pot,sunlight:'full-sun',shelter:'very-exposed'},layoutGarden).sunlight,'full-sun')
assert.equal(describePlantingPlace(pot,layoutGarden,{sunlight:'deep-shade'}).sunlight,'deep-shade')
assert.equal(describePlantingPlace({...pot,mapParentPlaceId:'missing'},layoutGarden).sunlight,undefined)
const { recommendPlanting } = load('src/utils/placePlanting.ts')
const lettuceEntry = entries.find(e => e.name.toLowerCase() === 'lettuce')
assert.match(recommendPlanting(lettuceEntry,deckConditions,zone,december).action,/container here/)
const mapFeatures = [
  {id:'lower',name:'Lower garden',kind:'area',points:shape},
  {id:'yard',name:'Sheep yards',kind:'animal-run',points:shape},
  {id:'trough',name:'Paddock trough',kind:'trough',points:[shape[0]]},
]
assert.equal(safeMapFeatures([...mapFeatures,{id:'bad',name:'bad',kind:'unknown',points:[]}]).length,3)
const mapMarkup = renderToStaticMarkup(React.createElement(GardenMap,{
  places:[deck,pot], plants:[], plans:[], mapFeatures, onSaveFeatures(){}, onCreatePlace(){},
  onUpdate(){}, onOpen(){}, onPlantingAdvice(){},
}))
assert.match(mapMarkup,/Open full-screen map/)
assert.match(mapMarkup,/Lower garden/)
assert.match(mapMarkup,/Sheep yards/)
assert.match(mapMarkup,/Paddock trough/)
assert.doesNotMatch(mapMarkup,/Blue pot/)
assert.match(mapMarkup,/Show pots on surfaces/)
console.log('Garden map checks passed: outline sizes, full-screen fit, area and farm landmarks, container guidance, inherited conditions and local overrides.')

const { plantingEvidenceAt, plantingEvidenceFor } = load('src/utils/placePlantingEvidence.ts')
const { recommendPlanting: rankedPlant } = load('src/utils/placePlanting.ts')
const potato = sowingRows.map(([name,category,...windows]) => ({name, aliases:[name],category,windows})).find(c => sameCrop(c.name,'Potato'))
const old = {id:'old',plantName:'Sebago',status:'finished',currentGrowingPlaceId:'new-spot',
  growingHistory:[{growingPlaceId:bed.id,startedDate:'2026-03-01',endedDate:'2026-06-30'}, {growingPlaceId:'new-spot',startedDate:'2026-06-30'}]}
const failure = {id:'loss',plantName:'Dutch Cream',status:'failed',currentGrowingPlaceId:bed.id}
const unrecorded = {id:'no-outcome',plantName:'Lettuce',currentGrowingPlaceId:bed.id,status:'growing'}
const elsewhere = {id:'else',plantName:'Potato',currentGrowingPlaceId:'elsewhere',status:'growing'}
const cropEvidenceGarden = { plantStories:[old,failure,unrecorded,elsewhere], harvests:[
  {id:'backdated',date:'2026-06-20',plantStoryIds:['old'],measurementAmount:1.4,measurementUnit:'kilogram',quality:'good'},
  {id:'moved',date:'2026-07-02',plantStoryIds:['old'],measurementAmount:4,quality:'good'},
  {id:'moving-day',date:'2026-06-30',plantStoryIds:['old'],measurementAmount:4,quality:'good'},
  {id:'explicit-elsewhere',date:'2026-06-20',plantStoryIds:['old'],growingPlaceId:'elsewhere',count:12},
  {id:'explicit-unlinked',date:'2026-06-21',cropDescription:'Potatoes',plantStoryIds:[],growingPlaceId:bed.id,count:2},
  {id:'no-yield',date:'2026-06-21',cropDescription:'Potatoes',plantStoryIds:[],growingPlaceId:bed.id,count:0},
  {id:'wrong-crop',date:'2026-06-21',cropDescription:'Sweet potato',plantStoryIds:[],growingPlaceId:bed.id,count:4},
  {id:'ambiguous-mix',date:'2026-06-21',plantStoryIds:['old','unrecorded'],growingPlaceId:bed.id,count:9},
  {id:'explicit-loss',date:'2026-06-21',plantStoryIds:['old'],growingPlaceId:bed.id,quality:'poor'},
]}
const local = plantingEvidenceAt(bed,cropEvidenceGarden)
const potatoEvidence = plantingEvidenceFor(['Potato'],local)
assert.equal(potatoEvidence.harvestCount,3)
assert.equal(potatoEvidence.quantifiedCount,2)
assert.equal(potatoEvidence.empty,1)
assert.equal(potatoEvidence.ratedWell,1)
assert.equal(potatoEvidence.ratedPoorly,1)
assert.equal(potatoEvidence.failed,1)
assert.equal(potatoEvidence.rankingBonus,0)
assert.match(potatoEvidence.summary,/marked failed here/)
assert.match(potatoEvidence.details.join(' '),/Latest measured harvest: 2 gathered/)
const resultsUnknown=plantingEvidenceFor(['Lettuce'],local)
assert.match(resultsUnknown.summary,/outcome here hasn’t been recorded/)
assert.equal(resultsUnknown.harvestCount,0)
assert.equal(plantingEvidenceFor(['Sweet potato'],local).harvestCount,1)
assert.equal(plantingEvidenceFor(['Tomato'],local).recorded,false)
const clash = rankedPlant(potato,describePlantingPlace({...bed,sunlight:'deep-shade'},cropEvidenceGarden),zone,december)
assert.equal(clash.unsuitable,true,'past produce never overrides a known poor fit')
const noteChoice=rankedPlant(lettuceEntry,describePlantingPlace({...bed,plantingConditions:{directSun:'morning',directSunHours:5}},cropEvidenceGarden),zone,december)
const evidenceMarkup=renderToStaticMarkup(React.createElement(PlacePlantingAdvice,{...fixture, spot:describePlantingPlace(bed,cropEvidenceGarden),choices:[noteChoice],totalChoices:1,assessedCount:1,notAssessedCount:0}))
assert.match(evidenceMarkup,/Place fit:/)
assert.match(evidenceMarkup,/Why here:/)
assert.match(evidenceMarkup,/When:/)
assert.match(evidenceMarkup,/Your garden records:/)
assert.match(evidenceMarkup,/outcome here hasn’t been recorded/)
console.log('Growing evidence checks passed: explicit and historical location, moved crops, ambiguous records, zero yield, failed stories, measured harvests and distinct reasons.')

const { buildGrowingPlaceHistory } = load('src/utils/growingPlaceHistory.ts')
const timeline = buildGrowingPlaceHistory(cropEvidenceGarden,bed)
assert.ok(timeline.some(row => row.id === 'harvest:backdated'))
assert.ok(timeline.some(row => row.id === 'harvest:explicit-unlinked'))
assert.ok(timeline.some(row => row.id === 'harvest:ambiguous-mix'),'a harvest of multiple crops can still belong to the same place')
assert.ok(!timeline.some(row => ['harvest:moved','harvest:moving-day','harvest:explicit-elsewhere'].includes(row.id)))
console.log('Place timeline checks passed: shows attributable harvests without guessing on moves or overriding an explicit place.')

const lawn = {id:'lawn',name:'Front lawn',kind:'grass-area',
  sunlight:'full-sun',mapDimensionsCm:{length:700,width:300},
  plantingConditions:{directSun:'morning',directSunHours:6,space:'roomy',drainage:'stays-wet'}}
const lawnGarden = {growingPlaces:[lawn],plantStories:[],harvests:[]}
const inGroundLawn = describePlantingPlace(lawn,lawnGarden)
const containerLawn = describePlantingPlace(lawn,lawnGarden,{growingMode:'containers'})
assert.equal(inGroundLawn.drainage,'stays-wet')
assert.equal(containerLawn.drainage,undefined)
assert.equal(containerLawn.space,undefined)
assert.equal(containerLawn.sunlight,'full-sun')
assert.equal(containerLawn.directSunHours,6)
assert.equal(containerLawn.containerSurface,true)
assert.equal(containerLawn.large,false)
assert.equal(containerLawn.question,'space')
assert.match(rankedPlant(lettuceEntry,containerLawn,zone,december).action,/container here/)
assert.equal(rankedPlant(lettuceEntry,inGroundLawn,zone,december).unsuitable,true)
const mixedLawn = {...lawn,plantingConditions:{...lawn.plantingConditions,
  growingMode:'both',containerSpace:'compact',containerDrainage:'free-draining'}}
const mixGround = describePlantingPlace(mixedLawn,lawnGarden)
const mixPots = describePlantingPlace(mixedLawn,lawnGarden,{adviceMode:'containers'})
assert.equal(mixGround.space,'roomy')
assert.equal(mixGround.drainage,'stays-wet')
assert.equal(mixPots.space,'compact')
assert.equal(mixPots.drainage,'free-draining')
assert.equal(get(assessPlantingCandidates(entries,mixPots,zone,december),'pumpkin'),undefined)
assert.equal(describePlantingPlace({...pot,plantingConditions:{growingMode:'ground',space:'compact'}},layoutGarden).container,true)
assert.equal(describePlantingPlace(deck,layoutGarden,{growingMode:'ground'}).containerSurface,true)
const bag = renderToStaticMarkup(React.createElement(PlacePlantingAdvice,{...fixture,spot:mixPots,answers:{adviceMode:'containers'},
  choices:[rankedPlant(lettuceEntry,mixPots,zone,december)],totalChoices:1,assessedCount:1,notAssessedCount:0}))
assert.match(bag,/How do you grow in this spot/)
assert.match(bag,/Which planting advice do you want/)
assert.match(bag,/Advice for pots and grow bags here/)
console.log('Growing-method checks passed: one area, shared sunlight, independent container space and drainage, and mixed advice without bag records.')


const { fitsPlantingGoal } = load('src/utils/placePlanting.ts')
const areaBed = {...bed, plantingConditions:{...bed.plantingConditions,plantableAreaM2:4}}
const partial = describePlantingPlace(areaBed,lawnGarden,{freeBed:'half'})
assert.equal(partial.bedAreaM2,4)
assert.equal(partial.room,'available')
assert.equal(describePlantingPlace(areaBed,lawnGarden,{freeBed:'none'}).room,'occupied')
assert.equal(describePlantingPlace(areaBed,lawnGarden,{bedAreaM2:''}).bedAreaM2,'')
const sameContainers = {...mixedLawn,plantingConditions:{...mixedLawn.plantingConditions,plantableAreaM2:4}}
const exactVolume = litres=>describePlantingPlace(sameContainers,lawnGarden,{adviceMode:'containers',containerLitres:litres,freeBed:'none'})
assert.equal(exactVolume(20).bedAreaM2,undefined)
assert.notEqual(exactVolume(20).room,'occupied','full bed and empty containers are different')
assert.equal(rankedPlant(lettuceEntry,exactVolume(4),zone,december).unsuitable,true)
assert.equal(rankedPlant(lettuceEntry,exactVolume(20),zone,december).unsuitable,false)
const smallBand = describePlantingPlace(sameContainers,lawnGarden,{adviceMode:'containers',containerVolumeBands:['5to10']})
assert.match(rankedPlant(lettuceEntry,smallBand,zone,december).checks.join(' '),/7.5 L/)
const broadPots = describePlantingPlace(sameContainers,lawnGarden,{adviceMode:'containers',browseVolumes:true,containerLitres:4})
assert.equal(broadPots.volumes.length,0)
const z = rankedPlant({name:'Alyssum',category:'Flowers',aliases:[]},mixPots,zone,december)
assert.equal(fitsPlantingGoal(z,'pollinators'),true)
assert.equal(fitsPlantingGoal(z,'edible'),false)
assert.equal(fitsPlantingGoal(rankedPlant(lettuceEntry,mixPots,zone,december),'edible'),true)
assert.equal(fitsPlantingGoal(rankedPlant(lettuceEntry,mixPots,zone,december),'less-watering'),false)
console.log('Planting decisions passed: area and free space are independent, volumes are not bed measurements, uncertain bands stay qualified, goals preserve actual fit.')

const reference = load('src/data/plantEncyclopaedia.ts').plantReferences
const refEntry = name => ({ ...reference.find(entry => entry.name === name), referenceOnly: true })
const sunny = describePlantingPlace({ ...bed, sunlight:'full-sun', plantingConditions:{ drainage:'free-draining' } }, garden)
const waterlogged = describePlantingPlace({ ...bed, sunlight:'full-sun', plantingConditions:{ drainage:'stays-wet' } }, garden)
const zinnia = sowingRows.find(row => row[0] === 'Zinnia')
const flower = { name: zinnia[0], category: zinnia[1], windows: zinnia.slice(2), aliases: [] }
assert.equal(rankedPlant(flower, sunny, zone, december).inWindow, true)
const tulip = rankedPlant(refEntry('Tulip'), sunny, zone, december)
assert.equal(tulip.unsuitable, false)
assert.equal(tulip.inWindow, false)
assert.match(tulip.timing, /autumn in Australia/)
assert.equal(rankedPlant(refEntry('Tulip'), waterlogged, zone, december).unsuitable, true)
const gladiolus = rankedPlant(refEntry('Gladiolus'), sunny, zone, december)
assert.equal(gladiolus.profile.method, 'plant')
assert.equal(gladiolus.window.length, 0)
assert.match(gladiolus.timing, /corms/)
const blueberry = rankedPlant({name:'Blueberry',category:'Food crops',aliases:[]}, sunny, zone, december)
assert.match(blueberry.checks.join(' '), /acidic soil/)
assert.equal(fitsPlantingGoal(blueberry,'edible'), true)
assert.equal(rankedPlant(refEntry('Waratah'), sunny, zone, december), undefined)
assert.equal(rankedPlant(refEntry('Sweet pea'), sunny, zone, december), undefined)
console.log('Expanded recommendations passed: flower timing, bulb timing separate from seed dates, bulb drainage, edible fruit and honest unknown fit.')

const { plantCareFor, plantCareLabels } = load('src/data/plantCareProfiles.ts')
assert.equal(plantCareLabels.length, 5)
assert.match(plantCareFor('Passionfruit').notes[2], /trellis/)
assert.match(plantCareFor('Broccoli').notes[3], /side shoots/)
assert.match(plantCareFor('Cauliflower').notes[3], /one main curd/)
assert.match(plantCareFor('Potatoes').notes[3], /full dig ends/)
assert.match(plantCareFor('Dahlia').notes[4], /resprout/)
assert.equal(plantCareFor('Vietnamese mint'), undefined, 'must not inherit common mint by name')
assert.equal(plantCareFor('Red Lady'), undefined, 'must not assume the potato when the name is ambiguous')
assert.equal(plantCareFor('Cordyline', 'Pink Passion').cultivarSpecific, true)
assert.equal(plantCareFor('Cordyline', 'Red Star').cultivarSpecific, false)
assert.match(plantCareFor('Heliconia').notes[4], /tropical perennial/)
const { compactPlantName, suggestPlantSpellings, varietyMatches } = load('src/data/plantVarieties.ts')
assert.equal(compactPlantName('Dragonfruit'), compactPlantName('Dragon Fruit'))
assert.deepEqual(suggestPlantSpellings('drgaonfruit',['Dragon fruit','Daffodil','Dahlia']), ['Dragon fruit'])
assert.deepEqual(suggestPlantSpellings('xyzzz',['Dragon fruit','Daffodil','Dahlia']), [])
assert.equal(varietyMatches('Tulip',{name:'Queen of Night',group:'Single late',aliases:['Queen of the Night']},'Queen of the Night tulip'),true)
console.log('Individual care profiles passed: repeated harvest, one main harvest, dormant regrowth and no guessed aliases.')
