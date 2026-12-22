const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const cache = new Map()
function load(name) {
  const resolved = path.resolve(name)
  if (cache.has(resolved)) return cache.get(resolved).exports
  const mod = { exports: {} }
  cache.set(resolved, mod)
  const compiled = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  new Function('require','module','exports',compiled)(child=>{
    if (!child.startsWith('.')) return require(child)
    const base = path.resolve(path.dirname(resolved), child)
    const next = ['', '.ts', '.tsx'].map(ext => base + ext).find(file => fs.existsSync(file) && fs.statSync(file).isFile())
    if (!next) throw Error('Missing dependency ' + child)
    return load(next)
  },mod,mod.exports)
  return mod.exports
}
const { getTodayWidget, cleanTodayWidgets, moveTodayWidget, readTodayWidgets, saveTodayWidgets, formatKnownWeight, dashboardMonth } = load('src/utils/todayWidgets.ts')
const { getCurrentSowingGroups } = load('src/data/sowingGuideCatalog.ts')
const now = new Date(2026,11,29,23,30)
const garden = { plans: [], harvests: [], gardenTrials: [] }
const widget = (id, extra = {}, climate = 'Subtropical', date = now, forecast) => getTodayWidget(id, { ...garden, ...extra }, date, climate, forecast)
assert.equal(widget('sowing').value, String(getCurrentSowingGroups('Subtropical','Dec').length))
assert(Number(widget('sowing').value) > 15)
assert.notEqual(widget('sowing', {}, 'Cool').value, widget('sowing', {}, 'Subtropical').value)
assert.equal(widget('sowing', {}, '').unit, 'Choose your climate')
assert.equal(widget('sowing', {}, 'Mars').value, '—')
assert.equal(widget('sowing', { weatherLocation: { label: 'Vancouver', countryCode: 'CA' } }).unit, 'Local dates unavailable')
assert.equal(widget('sowing', { weatherLocation: { label: 'unknown saved locality' } }).value, '—')
assert.equal(widget('sowing', { weatherLocation: { label: 'Approximate device location' } }).value,widget('sowing').value)
assert.match(widget('sowing').anchor, /dashboard/)
assert.equal(new Set(getCurrentSowingGroups('Subtropical','Dec').map(entry => entry.name.toLowerCase())).size, Number(widget('sowing').value))
const plans = [
  { date:'2026-12-28', status:'planned' }, { date:'2026-12-29', status:'planned' },
  { date:'2027-01-04', status:'planned' }, { date:'2027-01-05', status:'planned' },
  { date:'2027-01-01', status:'not-done' }, { date:'2026-12-30', status:'recorded' }, { date:'2026-02-31', status:'planned' },
]
assert.equal(widget('plans',{plans}).value,'2')
assert.equal(widget('plans').value,'0')
const read = (amount,unit,date='2026-12-10')=>({date,measurementAmount:amount,measurementUnit:unit})
const harvests = [
  read(850,'gram'),read(1.25,'kilogram'),read(40,'litre'),read(undefined,undefined),read(99,'basket'),
  read(5,'gram','2026-11-20'),read(5,'gram','2026-12-30'),read(5,'gram','2026-12-32'),
]
assert.deepEqual(widget('harvest',{ harvests }), { value:'5', unit:'harvests recorded', detail:'2.1 kg known weight · 2 of 5 weighed' })
assert.equal(widget('harvest',{harvests:[read(42,'litre'),read(100,'millilitre'),read(-2,'gram')]}).detail,'No total weight available.')
assert.equal(widget('harvest',{harvests:[read(0,'gram')]}).detail,'0 g known weight')
assert.match(widget('harvest').detail,/Nothing logged in December/)
assert.equal(widget('harvest',{harvests},'Subtropical',new Date(2027,0,1)).value,'0')
assert.equal(formatKnownWeight(62.49),'62.49 g')
assert.equal(widget('trials',{gardenTrials:[{status:'active'},{status:'active'},{status:'completed'},{status:'set-aside'},{}]}).value,'2')
assert.deepEqual(cleanTodayWidgets(['trials','bogus','sowing','trials',false,'plans']),['trials','sowing','plans'])
assert.deepEqual(moveTodayWidget(['trials','sowing','plans'],'plans',-1),['trials','plans','sowing'])
assert.deepEqual(moveTodayWidget(['trials','sowing','plans'],'trials',-1),['trials','sowing','plans'])
const defaultWidgets = ['sowing','plans','harvest','trials']
assert.deepEqual(readTodayWidgets(),defaultWidgets)
const preferences = new Map()
global.localStorage = { getItem:key=>preferences.get(key), setItem:(key,value)=>preferences.set(key,value) }
assert.deepEqual(readTodayWidgets(),defaultWidgets)
assert.equal(preferences.size,0)
assert(saveTodayWidgets(['harvest','plans']))
assert.deepEqual(readTodayWidgets(),['harvest','plans'])
assert(saveTodayWidgets([]))
assert.deepEqual(readTodayWidgets(),[])
assert.equal(preferences.size,1)
delete global.localStorage
assert.deepEqual(cleanTodayWidgets(['weather','growing','compost','investigations','next-sowing','bogus','weather']), ['weather','growing','compost','investigations','next-sowing'])
assert.equal(widget('growing',{plantStories:['growing','harvesting','planned','failed','finished',undefined].map(status=>({status}))}).value,'2')
assert.equal(widget('investigations',{gardenInvestigations:['open','open','concluded',undefined].map(status=>({status}))}).value,'2')
const batch = extra=>({setupId:'demo',started:'2026-12-20',...extra})
assert.equal(widget('compost',{compost:{setups:[{id:'demo'},{id:'no-batch'}],batches:[
  batch({}),batch({sealed:'2026-12-21'}),batch({finished:'2026-12-28'}),batch({emptied:'2026-12-27'}),
  batch({setupId:'missing'}),batch({started:'2026-12-30'}),batch({started:''}),
]}}).value,'2')
const compostWithEstimates = {setups:[{id:'demo',name:'Big bin',continuous:true},{id:'bok',name:'Bokashi'}],batches:[
  batch({fillLevelPercent:0,fillLevelRecordedOn:'2026-12-21'}),
  batch({setupId:'bok',sealed:'2026-12-26',fillLevelPercent:100,fillLevelRecordedOn:'2026-12-28'}),
  batch({setupId:'bok',sealed:'2026-12-27',fillLevelPercent:65,fillLevelRecordedOn:'2026-12-30'}),
  batch({finished:'2026-12-28',fillLevelPercent:90,fillLevelRecordedOn:'2026-12-29'}),
]}
assert.match(widget('compost',{compost:compostWithEstimates}).detail,/Bokashi.*Sealed \/ resting since 26\/12\/2026.*100% full on 28\/12\/2026/)
compostWithEstimates.batches.splice(1,1)
assert.match(widget('compost',{compost:compostWithEstimates}).detail,/Big bin.*Continuous.*0% full/)
assert.match(widget('compost',{compost:{setups:compostWithEstimates.setups,batches:[batch({fillLevelPercent:42})]}}).detail,/Fullness not recorded/)
const sow=(date,extra)=>({kind:'sow',status:'planned',date,title:'Test sowing',...extra})
assert.equal(widget('next-sowing',{plans:[
  sow('2026-12-28'),sow('2026-12-29',{kind:'plant'}),sow('2026-12-29',{status:'recorded'}),
  sow('2027-01-02',{plannedPlant:{plantName:'Tomato',variety:'Roma',quantity:3}}),sow('2027-01-03'),
]}).detail,'Tomato · Roma · Planned quantity: 3')
assert.match(widget('next-sowing',{plans:[sow('2027-01-02')]}).value,/2027/)
assert.equal(widget('next-sowing',{plans:[sow('2026-12-29')]}).value,'Today')
assert.equal(widget('next-sowing').unit,'Nothing scheduled')
const feb = dashboardMonth(new Date(2028, 1, 29, 1), 'en-AU')
assert.equal(feb.today, 29)
assert.equal(feb.dateKey, '2028-02-29')
assert.equal(feb.month, 'February 2028')
assert.match(feb.spoken, /Tuesday.*29 February 2028/)
assert.equal(feb.cells[0], null)
assert.equal(feb.cells[1], 1)
assert.equal(feb.cells[29], 29)
assert.equal(feb.cells.length, 35)
const check=(date,status='planned',customKindLabel='Watering check')=>({id:date,kind:'other',customKindLabel,date,status})
assert.equal(widget('watering-check',{plans:[check('2026-12-28'),check('2026-12-29'),check('2026-12-30'),check('2026-12-27','recorded'),check('2026-12-26','not-done'),check('2026-12-25','planned','Water these plants'),check('2026-11-31')]}).detail,'1 today · 1 overdue · Check soil moisture before watering.')
assert.equal(widget('watering-check',{plans:[check('2026-12-29'),check('2026-12-28')]}).plan.date,'2026-12-28')
assert.equal(widget('watering-check').value,'0')
assert.equal(widget('date-calendar').anchor,'#sprig-calendar-home')
const loc={label:'Example Town, Queensland',latitude:-27,longitude:153,countryCode:'AU'}
const observation=(date,original,extra={})=>({date,original,corrections:[],sourceName:'Demo gauge',...extra})
assert.equal(widget('weather').action,'Choose weather location')
assert.equal(widget('weather',{weatherLocation:loc}).action,'Open Weather to update')
const measurement=widget('weather',{weatherLocation:loc,growingPlaces:[{id:'bed',name:'Demo bed'}],weatherReadings:[
  observation('2026-12-30',{rainfallMm:99}),observation('2026-12-29',{rainfallMm:99},{corrections:[{metric:'rainfallMm',value:null}]}),
  observation('2026-12-29',{rainfallMm:99},{historicalEstimate:{locationKey:'0,0',locationLabel:'Unrelated forecast'}}),
  observation('2026-12-28',{rainfallMm:0,maxTemperatureC:34},{growingPlaceId:'bed'}),
]})
assert.deepEqual(measurement,{value:'0',unit:'mm rain',compact:true,detail:'Last saved observation · 28/12/2026 · Demo gauge · Demo bed · 34 °C max'})
assert.match(widget('weather',{weatherReadings:[observation('2026-12-27',{maxTemperatureC:32},{historicalEstimate:{locationLabel:'Somewhere'}})]}).detail,/Saved historical estimate/)
const forecast={current:{time:'2026-12-29T14:30'},hours:[],days:[{date:'2026-12-29',min:19,max:32,rainChance:0}],completedDays:[]}
assert.deepEqual(widget('weather',{weatherLocation:loc},'Subtropical',now,forecast),{
  value:'19–32',unit:'°C',compact:true,detail:'Forecast for Example Town, Queensland · Open-Meteo · 29/12/2026 2:30 pm local · 0% rain chance',
})
const {peekSharedLocalForecast, loadSharedLocalForecast, subscribeSharedLocalForecast}=load('src/utils/localWeatherForecast.ts')
const prevFetch=global.fetch, prevNow=Date.now
async function testPassiveWeather() {
  let fetched=0, updates=0
  let time=1000
  Date.now=()=>time
  global.fetch=async()=>{fetched++;return {ok:true,json:async()=>({current:{time:'2026-12-29T14:30'},daily:{time:['2026-12-29'],temperature_2m_max:[32]}})}}
  const stop=subscribeSharedLocalForecast(()=>updates++)
  try {
    assert.equal(peekSharedLocalForecast(loc),undefined)
    assert.equal(fetched,0)
    const loaded=await loadSharedLocalForecast(loc)
    assert.deepEqual(peekSharedLocalForecast(loc),loaded)
    assert.equal(peekSharedLocalForecast({...loc,longitude:155}),undefined)
    assert.equal(fetched,1)
    assert.equal(updates,1)
    time+=600_000
    assert.equal(peekSharedLocalForecast(loc),undefined)
    assert.equal(fetched,1,'expiry alone never fetches')
    global.fetch=async()=>{fetched++;return {ok:false}}
    await assert.rejects(loadSharedLocalForecast(loc))
    assert.equal(peekSharedLocalForecast(loc),undefined)
    assert.equal(updates,1)
  } finally {stop();global.fetch=prevFetch;Date.now=prevNow}
}
testPassiveWeather().then(()=>console.log('Dashboard widgets: four original defaults, all eleven options, crop groups, active records, sow dates, weather provenance and passive cache expiry passed.')).catch(error=>{console.error(error);process.exitCode=1})
