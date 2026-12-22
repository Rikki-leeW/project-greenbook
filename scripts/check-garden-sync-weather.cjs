const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { webcrypto } = require('node:crypto')

function load(path, modules = {}, globals = {}) {
  const source = fs.readFileSync(path, 'utf8').replaceAll('import.meta.env.VITE_GARDEN_SYNC_ENDPOINT', "'https://sync.invalid/'")
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
  const context = { exports: {}, require: name => modules[name] ?? {}, crypto: webcrypto, TextEncoder, TextDecoder, URL, URLSearchParams, Headers,
    Uint8Array, Blob, AbortController, DOMException, fetch, TypeError, Error, setTimeout, clearTimeout, ...globals }
  vm.runInNewContext(outputText, context, { filename: path })
  return context.exports
}

const date = load('src/utils/recordDate.ts')
const compost = load('src/utils/compostFill.ts', { './recordDate':date })
const storage = load('src/services/storage.ts', { '../utils/compostFill':compost })
const part = load('src/services/gardenSyncParts.ts', { './storage':storage })
const api = load('src/services/gardenSync.ts', { './storage':storage, './gardenSyncParts':part })
const receipts = load('src/services/gardenSyncReceipt.ts')
const weather = load('src/utils/weatherReadings.ts', { './recordDate':date })
const resolver = load('src/services/gardenSyncWeather.ts', { './gardenSync':api, './gardenSyncParts':part })
const clone = value => JSON.parse(JSON.stringify(value))
const day = {date:'2026-12-21', locationKey:'synthetic', locationLabel:'Fixture', capturedAt:'2026-12-22T07:00:00.000Z', rainfallMm:7}
const previousSync = '2026-12-18T07:00:00.000Z'
const norm = storage.normalizeGardenData
const withWeather = (garden, ...days) => ({...garden,weatherReadings:weather.addHistoricalWeather(garden.weatherReadings,days)})

async function scenario({local, linked, baseline, race, stamp = previousSync, actualTransport, code = 'fixture only', initialRevision = '"16"'}) {
  let current = { gardenData:clone(local), updatedAt:'local-v16' }
  let link = { id:'link', code, revision:initialRevision, fingerprint:baseline, syncedAt:stamp,
    lastSent:receipts.makeGardenSyncReceipt(local, initialRevision, previousSync) }
  let cloud = { garden:clone(linked), revision:'"26"' }
  const sent = [], committed = [], checks = []
  let applied, appState
  const fixture = {...api,
    fetchLinkedGarden: async (_code, known, options) => {
      options?.onIncremental?.(true)
      checks.push(known)
      if (race === 'newer-link' && known === '"26"') return { ...cloud, revision:'"27"' }
      if (race === 'local-save' && known === '"26"') current.updatedAt = 'newer-local-edit'
      return known === cloud.revision ? null : clone(cloud)
    },
    sendIncrementalGarden: async (_code, expected, garden) => {
      if (race === 'second-upload' || expected !== cloud.revision) return null
      sent.push(clone(garden))
      cloud = {revision:'"27"',garden:clone(garden)}
      return cloud.revision
    },
    commitGardenSync: async (updatedAt, oldLink, next, incoming) => {
      if (link.revision !== oldLink.revision || updatedAt !== current.updatedAt) return false
      committed.push({next:clone(next),incoming:incoming && clone(incoming)})
      link = clone(next)
      if (incoming) current = {gardenData:clone(incoming),updatedAt:'committed-v26'}
      return true
    },
  }
  if (actualTransport) {
    fixture.fetchLinkedGarden = actualTransport.fetchLinkedGarden
    fixture.sendIncrementalGarden = actualTransport.sendIncrementalGarden
  }
  function mount() {
    appState = []
    const react = {useState(initial) {
      const index = appState.length
      appState.push(typeof initial === 'function' ? initial() : initial)
      return [appState[index],next => { appState[index] = next }]
    }, useRef:current => ({current}), useEffect:() => {}, useLayoutEffect:fn => fn()}
    const db = {gardenLinks:{get:async () => clone(link)},gardenSnapshots:{get:async () => clone(current)}}
    return load('src/hooks/useGardenSync.ts',{
      react, '../services/backup':{}, '../services/gardenSync':fixture, '../services/gardenSyncWeather':resolver,
      '../services/gardenSyncReceipt':receipts, '../services/sprigDatabase':{sprigDatabase:db}, '../services/storage':{waitForPendingGardenSaves:async () => {}},
    }, {document:{hidden:false,querySelector:() => null}, navigator:{onLine:true}}).default(
      clone(current.gardenData), true, garden => { applied = clone(garden) })
  }
  return {run:async () => { const hook=mount(); await hook.syncNow(); return appState[1] },
    info:() => ({link:clone(link),sent,committed,checks,applied}) }
}

async function verifyRealWorkerClients(clean) {
  const { DatabaseSync } = require('node:sqlite')
  const { default: worker, LinkedGarden } = await import('../garden-sync/worker.mjs')
  const db = new DatabaseSync(':memory:')
  const garden = new LinkedGarden({storage:{
    sql:{exec:(sql,...values) => { const rows = db.prepare(sql).all(...values.map(x => x instanceof ArrayBuffer ? new Uint8Array(x) : x)); return {toArray:() => rows} }},
    transactionSync(fn) {
      db.exec('BEGIN')
      try { const value = fn(); db.exec('COMMIT'); return value }
      catch (error) { db.exec('ROLLBACK'); throw error }
    },
  }})
  const endpoint = 'https://sync.invalid'
  const env = { GARDEN_SYNC_ORIGINS:endpoint, GARDEN_SYNC_PILOT:'pilot-fixture', GARDENS:{get:() => garden,idFromName:() => 'weather-test'} }
  const requests = async (url, options) => worker.fetch(new Request(url,options),env)
  const createClient = device => load('src/services/gardenSync.ts', {
    './storage':storage, './gardenSyncParts':load('src/services/gardenSyncParts.ts',{
      './storage':storage,'./backup':{validateGardenBackup:backup => ({...backup,gardenData:storage.normalizeGardenData(backup.gardenData)})},
    }),
  }, {fetch:requests,localStorage:{getItem:() => device,setItem:() => {}}})
  const pc = createClient('a'.repeat(32)), phone = createClient('b'.repeat(32))
  const code = pc.createGardenLinkCode()
  const firstHash = await pc.gardenSyncFingerprint(clean)
  assert.equal(await pc.sendLinkedGarden(code,'"0"',clean,firstHash,'pilot-fixture'),'"1"')
  await pc.fetchLinkedGarden(code, '"1"')
  await phone.fetchLinkedGarden(code, undefined)
  let newest = clean
  let token = '"1"'
  for (let i=2; i<=16; i++) {
    newest = {...newest, gardenNotes:[...newest.gardenNotes, {id:'baseline-'+i,title:'Baseline item '+i}]}
    token = await pc.sendIncrementalGarden(code, token, newest, await pc.gardenSyncFingerprint(newest))
    assert.equal(token, JSON.stringify(String(i)))
  }
  const savedBase = clone(newest)
  const baseline = await pc.gardenSyncFingerprint(savedBase)
  for (let i=17; i<=26; i++) {
    newest = {...newest,gardenNotes:[...newest.gardenNotes,{id:'phone-'+i,title:'Saved from phone '+i}]}
    token = await phone.sendIncrementalGarden(code, token, newest, await phone.gardenSyncFingerprint(newest))
    assert.equal(token, JSON.stringify(String(i)))
  }
  const pcLocal = withWeather(savedBase, day)
  const localManual = {...pcLocal,gardenNotes:[...pcLocal.gardenNotes,{id:'unsent-manual',title:'Preserve my real local note'}]}
  const manual = await scenario({local:localManual,linked:newest,baseline,code,actualTransport:pc})
  assert.match(await manual.run(), /Both devices changed/)
  assert.equal(manual.info().committed.length,0)
  assert.equal(await phone.fetchLinkedGarden(code,'"26"'),null,'real local edit never changes the server in conflict')
  let interruptUpload = true
  const desktop = await scenario({local:pcLocal, linked:newest, baseline, code,
    actualTransport:{ ...pc, sendIncrementalGarden:async (...args) => {
      if (interruptUpload) throw new Error('Fixture network interrupted before upload')
      return pc.sendIncrementalGarden(...args)
    } } })
  assert.match(await desktop.run(), /New local weather estimates were kept/)
  assert.equal(desktop.info().link.revision,'"26"')
  assert.equal(desktop.info().applied.gardenNotes.length,newest.gardenNotes.length)
  assert.equal(desktop.info().applied.weatherReadings.length,1)
  assert.match(await desktop.run(), /Could not finish sending this garden/)
  assert.equal(desktop.info().link.lastSent.revision,'"16"')
  assert.equal(desktop.info().applied.weatherReadings.length,1)
  assert.equal(await phone.fetchLinkedGarden(code,'"26"'),null,'failed upload did not advance the server')
  interruptUpload = false
  assert.match(await desktop.run(), /Garden sent from this device/)
  assert.equal(desktop.info().link.lastSent.revision,'"27"')
  const mobile = await scenario({local:newest,linked:newest,baseline:await phone.gardenSyncFingerprint(newest),code,
    initialRevision:'"26"',actualTransport:phone})
  assert.match(await mobile.run(), /Linked garden received and saved here/)
  assert.equal(mobile.info().link.lastReceived.revision,'"27"')
  assert.equal(mobile.info().applied.weatherReadings[0].id,pcLocal.weatherReadings[0].id)
  assert.deepEqual(mobile.info().applied.gardenNotes,newest.gardenNotes)
  db.close()
  console.log('Two independent browser adapters using the real SQLite worker: v16/v26, interrupted upload and reopen, version 27 receipt and preservation passed.')
}
;(async () => {
  const clean = norm({plantStories:[],growingPlaces:[],harvests:[{id:'harvest16'}],gardenNotes:[{id:'note1', title:'original note'}]})
  const baseline = await api.gardenSyncFingerprint(clean)
  const phone = {...clean,harvests:[...clean.harvests,{id:'harvest26', photoUrls:['data:image/png;base64,YQ==']}]}
  const baseRun = await scenario({local:clean,linked:phone,baseline})
  assert.match(await baseRun.run(),/received and saved/)
  assert.deepEqual(baseRun.info().checks,['"16"'])
  const pc = withWeather(clean, day)
  const weatherRun = await scenario({local:pc,linked:phone,baseline})
  assert.match(await weatherRun.run(),/New local weather estimates were kept/)
  let x = weatherRun.info()
  assert.equal(x.applied.harvests.length,2)
  assert.equal(x.applied.weatherReadings[0].id,pc.weatherReadings[0].id)
  assert.equal(x.link.lastReceived.revision,'"26"'); assert.equal(x.link.lastReceived.harvests,2)
  assert.equal(x.link.lastReceived.photoAttachments,1); assert.equal(x.link.lastSent.revision,'"16"')
  assert.equal(x.link.fingerprint, await api.gardenSyncFingerprint(phone), 'track actual remote, not local appended estimates')
  assert.deepEqual(x.checks,['"16"','"26"'])
  assert.equal(x.sent.length,0,'first pass receives, does not claim an upload')
  assert.match(await weatherRun.run(),/Garden sent from this device/, 'ordinary sync after reopening sends retained weather')
  x=weatherRun.info()
  assert.equal(x.sent.length,1); assert.equal(x.sent[0].weatherReadings.length,1)
  assert.equal(x.link.lastSent.revision,'"27"'); assert.equal(x.link.lastReceived.revision,'"26"')
  assert.equal(x.link.fingerprint, await api.gardenSyncFingerprint(x.sent[0]))
  const uploadRace = await scenario({local:pc,linked:phone,baseline,race:'second-upload'})
  assert.match(await uploadRace.run(),/New local weather estimates were kept/)
  assert.match(await uploadRace.run(),/A newer copy is available/)
  assert.equal(uploadRace.info().sent.length,0)
  assert.equal(uploadRace.info().link.lastSent.revision,'"16"')
  assert.equal(uploadRace.info().applied.weatherReadings.length,1)
  const phoneSame = withWeather(phone,{...day,capturedAt:'2026-12-22T07:01:00.000Z'})
  const sameRun = await scenario({local:pc,linked:phoneSame,baseline})
  assert.match(await sameRun.run(),/received and saved/)
  assert.equal(sameRun.info().applied.weatherReadings[0].id,phoneSame.weatherReadings[0].id)
  assert.match(await sameRun.run(),/up to date/); assert.equal(sameRun.info().sent.length,0)
  const phoneDistinct = withWeather(phone,{...day,date:'2026-12-20'})
  const distinctRun = await scenario({local:pc,linked:phoneDistinct,baseline})
  assert.match(await distinctRun.run(),/New local weather estimates were kept/)
  assert.equal(distinctRun.info().applied.weatherReadings.length,2)
  for (const cases of [
    {local:pc, linked:withWeather(phone,{...day,rainfallMm:9})},
    {local:{...pc,gardenNotes:[{id:'note1',title:'Genuine PC edit',photoUrls:['data:image/png;base64,Yw==']}]},linked:phone},
    {local:{...pc,weatherReadings:[{...pc.weatherReadings[0],notes:'Reviewed this personally'}]},linked:phone},
    {local:{...pc,weatherReadings:[{...pc.weatherReadings[0],corrections:[{id:'local correction'}]}]},linked:phone},
    {local:pc,linked:{...phoneSame,weatherReadings:[{...phoneSame.weatherReadings[0],notes:'Remote edit'}]}},
    {local:pc,linked:phone,stamp:''},
    {local:pc,linked:phone,baseline:'v2:cannot-prove'},
  ]) {
    const conflicted = await scenario({baseline,...cases})
    assert.match(await conflicted.run(),/Both devices changed/)
    assert.equal(conflicted.info().committed.length,0)
    assert.equal(conflicted.info().sent.length,0)
  }
  const remoteRace = await scenario({local:pc,linked:phone,baseline,race:'newer-link'})
  assert.match(await remoteRace.run(),/newer copy is available/)
  assert.equal(remoteRace.info().committed.length,0); assert.equal(remoteRace.info().sent.length,0)
  const localRace = await scenario({local:pc,linked:phone,baseline,race:'local-save'})
  assert.match(await localRace.run(),/Couldn’t record this sync check/)
  assert.equal(localRace.info().committed.length,0); assert.equal(localRace.info().sent.length,0)
  await verifyRealWorkerClients(clean)
  console.log('Generated weather sync: baseline proof, v16/v26, receipts, repeat/reload upload, overlap conflicts and revision/save races passed.')
})().catch(error => { console.error(error); process.exitCode = 1 })
