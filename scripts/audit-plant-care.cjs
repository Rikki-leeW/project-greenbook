#!/usr/bin/env node
const fs=require('node:fs'), path=require('node:path'), ts=require('typescript')
const cache=new Map()
function load(file) {
 file=path.resolve(file)
 if(cache.has(file)) return cache.get(file).exports
 const m={exports:{}}; cache.set(file,m)
 const extra=file.endsWith('SowingGuide.tsx')? '\nexport {guide, growingTips}\n':''
 const js=ts.transpileModule(fs.readFileSync(file,'utf8')+extra,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function('require','module','exports',js)(name=>{
  if(name.endsWith('.css'))return {}
  if(!name.startsWith('.'))return require(name)
  const base=path.resolve(path.dirname(file),name)
  const target=['','.ts','.tsx'].map(ext=>base+ext).find(candidate=>fs.existsSync(candidate)&&fs.statSync(candidate).isFile())
  if(!target)throw Error(name)
  return load(target)
 },m,m.exports);return m.exports
}
const {guide,growingTips}=load('src/components/knowledge/SowingGuide.tsx')
const {plantCareFor}=load('src/data/plantCareProfiles.ts')
const {hasPlantingProfile}=load('src/utils/placePlanting.ts')
const {seedStarting,windowMonths}=load('src/data/sowingWindows.ts')
const {cropKey}=load('src/data/cropIdentity.ts')
const {getHarvestReadiness,harvestEstimateEntries}=load('src/data/harvestEstimates.ts')
const {varietyParent,builtInVarieties}=load('src/data/plantVarieties.ts')
const visible=guide.filter(e=>!varietyParent(e.name))
const incomplete=[]
const counts={total:visible.length,full:0,partial:0,referenceOnly:0,hasSowingWindow:0,varieties:0,exactVarietyCare:0}
for(const e of visible){
 const names=[e.name,...e.aliases].map(cropKey)
 const chart=e.windows?.some(w=>windowMonths(w).length)
 if(chart)counts.hasSowingWindow++
 if(plantCareFor(e.name))counts.full++
 else {
  const existing = hasPlantingProfile(e)||(!e.referenceOnly&&(chart||names.some(n=>seedStarting[n]||growingTips[n])||getHarvestReadiness(e.name,'')||harvestEstimateEntries.some(([n])=>names.includes(cropKey(n)))))
  if(existing) counts.partial++
  else counts.referenceOnly++
  incomplete.push({name:e.name, category:e.category, status:existing?'partial':'lookup-only', source:e.reference?.source})
 }

}
for(const [crop,opts] of builtInVarieties()) for(const variant of opts){counts.varieties++; if(plantCareFor(crop,variant.name)?.cultivarSpecific)counts.exactVarietyCare++}
console.log(JSON.stringify(process.argv.includes('--list-incomplete') ? {counts, incomplete} : counts, null, 2))
