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
const nickname = load('src/utils/gardenNickname.ts')
const storage = load('src/services/storage.ts', { '../utils/compostFill':compost,'../utils/gardenNickname':nickname })
const part = load('src/services/gardenSyncParts.ts', { './storage':storage })
const api = load('src/services/gardenSync.ts', { './storage':storage, './gardenSyncParts':part })
const receipts = load('src/services/gardenSyncReceipt.ts')
const weather = load('src/utils/weatherReadings.ts', { './recordDate':date })
const resolver = load('src/services/gardenSyncWeather.ts', { './gardenSync':api, './gardenSyncParts':part })
const nickResolver = load('src/services/gardenSyncNickname.ts',{
  './gardenSync':api,'./gardenSyncWeather':resolver,
})
const clone = value => JSON.parse(JSON.stringify(value))
const day = {date:'2026-12-21', locationKey:'synthetic', locationLabel:'Fixture', capturedAt:'2026-12-22T07:00:00.000Z', rainfallMm:7}
const previousSync = '2026-12-18T07:00:00.000Z'
const norm = storage.normalizeGardenData
const withWeather = (garden, ...days) => ({...garden,weatherReadings:weather.addHistoricalWeather(garden.weatherReadings,days)})

async function scenario({local, linked, baseline, race, stamp = previousSync, actualTransport, code = 'fixture only', initialRevision = '"16"', legacyNickname, nicknameBaseline, offline = false}) {
  let current = { gardenData:clone(local), updatedAt:'local-v16' }
  let link = { id:'link', code, revision:initialRevision, fingerprint:baseline, syncedAt:stamp, gardenerNicknameBaseline:nicknameBaseline,
    lastSent:receipts.makeGardenSyncReceipt(local, initialRevision, previousSync) }
  let cloud = { garden:clone(linked), revision:'"26"' }
  const sent = [], committed = [], checks = []
  let applied, appState
  const fixture = {...api,
    fetchLinkedGarden: async (_code, known, options) => {
      options?.onIncremental?.(true)
      checks.push(known)
      if (race === 'network-fail') throw new Error('Network fixture disconnected')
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
      if (race === 'reject-store') return false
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
      '../services/gardenSyncNickname':nickResolver, '../utils/gardenNickname':nickname,
      '../services/gardenSyncReceipt':receipts, '../services/sprigDatabase':{sprigDatabase:db}, '../services/storage':{waitForPendingGardenSaves:async () => {}},
    }, {document:{hidden:false,querySelector:() => null}, navigator:{onLine:!offline}}).default(
      clone(current.gardenData), true, garden => { applied = clone(garden) }, legacyNickname)
  }
  return {run:async () => { const hook=mount(); await hook.syncNow(); return appState[1] },
    info:() => ({link:clone(link),sent,committed,checks,applied,agreement:appState[8],agreementCurrent:appState[9]}) }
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
  // Both clients stay on the real worker, with no test shortcut to the transport.
  const v27 = mobile.info().applied
  const migration = await scenario({local:v27,linked:v27,baseline:await pc.gardenSyncFingerprint(v27),code,
    initialRevision:'"27"',actualTransport:pc,legacyNickname:'Rikki'})
  assert.match(await migration.run(),/Nickname saved here/)
  assert.equal(migration.info().link.lastSent.revision,'"27"')
  assert.deepEqual(migration.info().applied.gardenerNickname,{value:'Rikki',kind:'legacy'})
  assert.equal(await phone.fetchLinkedGarden(code,'"27"'),null,'migration stage did not yet upload')
  assert.match(await migration.run(),/Garden sent from this device/)
  assert.equal(migration.info().link.lastSent.revision,'"28"')
  const blank = await scenario({local:v27,linked:v27,baseline:await phone.gardenSyncFingerprint(v27),code,
    initialRevision:'"27"',actualTransport:phone})
  assert.match(await blank.run(), /Linked garden received and saved here/)
  const v28 = blank.info().applied
  assert.deepEqual(v28.gardenerNickname,{value:'Rikki',kind:'legacy'})
  assert.deepEqual(v28.gardenNotes,v27.gardenNotes)
  const old = v28.gardenerNickname
  const hash28 = await pc.gardenSyncFingerprint(v28)
  const explicit = await scenario({local:{...v28,gardenerNickname:{value:'Babe',kind:'explicit'}},linked:v28,baseline:hash28,
    nicknameBaseline:old,code,initialRevision:'"28"',actualTransport:pc})
  assert.match(await explicit.run(),/Garden sent from this device/)
  const conflictingEdit = await scenario({local:{...v28,gardenerNickname:{value:'Fern',kind:'explicit'}},linked:v28,baseline:hash28,
    nicknameBaseline:old,code,initialRevision:'"28"',actualTransport:phone})
  assert.match(await conflictingEdit.run(),/Both devices changed/)
  assert.equal(conflictingEdit.info().committed.length,0)
  const update = await phone.fetchLinkedGarden(code,'"28"')
  assert.equal(update.revision,'"29"')
  assert.equal(update.garden.gardenerNickname.value,'Babe')
  const clear = await scenario({local:{...update.garden,gardenerNickname:{value:'',kind:'explicit'}},linked:update.garden,
    baseline:await phone.gardenSyncFingerprint(update.garden),nicknameBaseline:update.garden.gardenerNickname, code,initialRevision:'"29"',actualTransport:phone})
  assert.match(await clear.run(),/Garden sent from this device/)
  const receiveClear = await scenario({local:update.garden,linked:update.garden,baseline:await pc.gardenSyncFingerprint(update.garden),
    nicknameBaseline:update.garden.gardenerNickname,legacyNickname:'Rikki',code,initialRevision:'"29"',actualTransport:pc})
  assert.match(await receiveClear.run(),/Linked garden received and saved here/)
  assert.deepEqual(receiveClear.info().applied.gardenerNickname,{value:'',kind:'explicit'})
  assert.match(await receiveClear.run(),/Garden is up to date/)
  assert.equal((await pc.fetchLinkedGarden(code,'"30"')),null,'old local nickname cannot resurrect an explicit clear')
  const agreement = receiveClear.info().agreement
  assert.equal(agreement.revision,'"30"')
  assert.equal(receiveClear.info().agreementCurrent,true)
  assert.equal(receiveClear.info().link.lastReceived.revision,'"30"')
  assert.equal(receiveClear.info().link.lastSent.revision,'"29"')
  console.log('Linked nickname: actual worker legacy import, blank device, explicit edit, distinct conflict and intentional clear verified.')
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
  const initialAgreement = await scenario({local:clean,linked:clean,baseline,initialRevision:'"26"'})
  assert.match(await initialAgreement.run(),/Garden is up to date/)
  assert.equal(initialAgreement.info().agreement.revision,'"26"')
  assert.equal(initialAgreement.info().agreementCurrent,true)
  assert.equal(initialAgreement.info().committed.length,0)
  const failedMigration = await scenario({local:clean,linked:clean,baseline,initialRevision:'"26"',legacyNickname:'Rikki',race:'reject-store'})
  assert.match(await failedMigration.run(),/garden changed while preparing/)
  assert.equal(failedMigration.info().agreementCurrent,false)
  assert.equal(failedMigration.info().sent.length,0)
  assert.equal(failedMigration.info().applied,undefined)
  const offline = await scenario({local:clean,linked:phone,baseline,offline:true})
  assert.match(await offline.run(),/Offline/)
  assert.equal(offline.info().agreementCurrent,false)
  assert.equal(offline.info().checks.length,0)
  const networkFailure = await scenario({local:clean,linked:phone,baseline,race:'network-fail'})
  assert.match(await networkFailure.run(),/Network fixture disconnected/)
  assert.equal(networkFailure.info().agreementCurrent,false)
  const stagedName = {...clean,gardenerNickname:{value:'Rikki',kind:'legacy'}}
  const nicknameAndRemote = await scenario({local:stagedName,linked:phone,baseline})
  assert.match(await nicknameAndRemote.run(),/Your nickname was kept/)
  assert.equal(nicknameAndRemote.info().applied.gardenerNickname.value,'Rikki')
  assert.equal(nicknameAndRemote.info().applied.harvests.length,2)
  const precedence = await scenario({local:stagedName,linked:{...phone,gardenerNickname:{value:'',kind:'explicit'}},baseline})
  assert.match(await precedence.run(),/received and saved/)
  assert.deepEqual(precedence.info().applied.gardenerNickname,{value:'',kind:'explicit'})
  const manualAndName = await scenario({local:{...stagedName,gardenNotes:[{id:'actual-edit',title:'Keep this'}]},linked:phone,baseline})
  assert.match(await manualAndName.run(),/Both devices changed/)
  assert.equal(manualAndName.info().committed.length,0)
  assert.equal(manualAndName.info().agreementCurrent,false)
  await verifyRealWorkerClients(clean)
  console.log('Generated weather sync: baseline proof, v16/v26, receipts, repeat/reload upload, overlap conflicts and revision/save races passed.')
})().catch(error => { console.error(error); process.exitCode = 1 })
