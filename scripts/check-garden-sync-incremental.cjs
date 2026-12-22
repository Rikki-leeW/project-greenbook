const assert = require('node:assert/strict')
const { DatabaseSync } = require('node:sqlite')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { webcrypto } = require('node:crypto')
function load(file, requires, fetch, device) {
  const source = fs.readFileSync(file, 'utf8')
    .replaceAll('import.meta.env.VITE_GARDEN_SYNC_ENDPOINT', "'https://fixture.invalid/'")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const context = {
    exports:{}, require:name => requires[name] ?? {},
    TextEncoder, TextDecoder, Uint8Array, URL, URLSearchParams, Headers, AbortController, DOMException,
    crypto:webcrypto, localStorage:{getItem:() => device,setItem:() => {}}, Blob, setTimeout, clearTimeout, fetch, TypeError, Error,
  }
  vm.runInNewContext(outputText, context)
  return context.exports
}

;(async () => {
  const { default:worker, LinkedGarden } = await import('../garden-sync/worker.mjs')
  const db = new DatabaseSync(':memory:')
  const garden = new LinkedGarden({ storage:{
    sql:{exec:(text,...values) => { const rows = db.prepare(text).all(...values.map(value => value instanceof ArrayBuffer ? new Uint8Array(value) : value)); return {toArray:() => rows} }},
    transactionSync(fn) {
      db.exec('BEGIN')
      try { const result = fn(); db.exec('COMMIT'); return result }
      catch (error) { db.exec('ROLLBACK'); throw error }
    },
  } })
  const env = {
    GARDEN_SYNC_ORIGINS:'https://fixture.invalid',
    GARDEN_SYNC_PILOT:'pilot-fixture',
    GARDENS:{get:() => garden,idFromName:() => 'test'},
  }
  const calls = []
  let tamperManifest = false
  let failCommit = false
  let versionMode = ''
  const requests = async (url, init) => {
    const request = new Request(url, init)
    const result = failCommit && request.method === 'POST' && url.searchParams.get('format') === '3'
      ? new Response(null,{status:400})
      : await worker.fetch(request,env)
    const bodyBytes = init?.body instanceof Blob ? init.body.size : (init?.body?.length ?? 0)
    const call = {method:request.method,format:url.searchParams.get('format'),block:url.searchParams.get('block'),status:result.status,bytes:bodyBytes}
    calls.push(call)
    if (result.headers.get('X-Garden-Manifest') && tamperManifest) {
      const manifest = await result.json()
      manifest.ids.reverse()
      return new Response(JSON.stringify(manifest),{headers:result.headers})
    }
    if (versionMode && result.headers.has('ETag')) {
      const headers = new Headers(result.headers)
      if (versionMode === 'missing-tag') headers.delete('ETag')
      if (versionMode === 'weak-tag') {
        headers.set('ETag', 'W/' + headers.get('ETag'))
        headers.delete('X-Garden-Version')
      }
      if (versionMode === 'mismatch') headers.set('X-Garden-Version', '99')
      return new Response(result.body, {status:result.status, headers})
    }
    return result
  }
  const storage = {normalizeGardenData:data => data}
  const parts = load('src/services/gardenSyncParts.ts',{
    './storage':storage,
    './backup':{validateGardenBackup:backup => backup},
  })
  const bindings = {'./gardenSyncParts':parts,'./storage':storage}
  const api = load('src/services/gardenSync.ts',bindings,requests,'a'.repeat(32))
  const phone = load('src/services/gardenSync.ts',bindings,requests,'b'.repeat(32))
  const code = api.createGardenLinkCode()
  const initial = {
    gardenNotes:[{title:'Initial notes',photoUrls:['data:image/jpeg;base64,' + 'z'.repeat(300_000)]}],
    gardenMapFeatures:[{id:'bed', label:'Bed'}],
    plantStories:[
      {id:'first', photoUrls:['data:image/png;base64,' + 'x'.repeat(900_000)]},
      {id:'second', photoUrls:['data:image/png;base64,' + 'y'.repeat(900_000)]},
    ],
  }
  const toPc = {...initial, gardenNotes:[...initial.gardenNotes,{title:'PC note'}]}
  const toPhone = {...toPc, gardenNotes:[...toPc.gardenNotes,{title:'Phone note'}]}
  const backToPc = {...toPhone, gardenNotes:[...toPhone.gardenNotes,{title:'Second PC note'}]}
  const copy = value => JSON.parse(JSON.stringify(value))
  const blocks = (kind, format) => calls.filter(c => c.method === kind && c.format === format && c.block)
  const early = await api.sendLinkedGarden(code,'"0"',initial,await api.gardenSyncFingerprint(initial),'pilot-fixture')
  assert.equal(early,'"1"')
  const legacy = await worker.fetch(new Request('https://fixture.invalid/garden?format=2',{
    headers:{Authorization:'Bearer ' + 'b'.repeat(64)},
  }),env)
  assert.equal(legacy.status,200)
  assert.equal(legacy.headers.get('X-Garden-Version'),'1')
  assert.ok(legacy.headers.get('Access-Control-Expose-Headers').includes('X-Garden-Version'))
  let supports = false
  assert.equal(await api.fetchLinkedGarden(code,'"1"',{onIncremental:value => { supports=value }}),null)
  assert.equal(supports,false,'keep using regular sync until two updated devices are seen')
  assert.deepEqual(copy((await phone.fetchLinkedGarden(code,undefined,{onIncremental:value => { supports=value }})).garden),initial)
  assert.equal(supports,true)
  calls.length = 0
  assert.equal(await api.sendIncrementalGarden(code,'"1"',toPc,await api.gardenSyncFingerprint(toPc)),'"2"')
  assert.ok(blocks('PUT','3').reduce((acc,c) => acc+c.bytes,0) > 1_800_000, 'migration seeds the full garden once')
  calls.length = 0
  assert.deepEqual(copy((await api.fetchLinkedGarden(code,'"1"',{localGarden:initial})).garden),toPc)
  assert.equal(blocks('GET','3').length,1,'linked receiver should download just the updated notes block')
  assert.equal((await worker.fetch(new Request('https://fixture.invalid/garden?format=2',{
    headers:{Authorization:'Bearer ' + 'b'.repeat(64), 'If-None-Match':'"1"'},
  }),env)).status,426,'older browser gets update required, not a misleading success')
  versionMode='weak-tag'
  assert.deepEqual(copy((await phone.fetchLinkedGarden(code,'"1"',{localGarden:initial})).garden),toPc)
  versionMode='mismatch'
  await assert.rejects(phone.fetchLinkedGarden(code,'"1"',{localGarden:initial}),/invalid version/)
  versionMode='missing-tag'
  for (const [base,next,rev,target] of [[toPc,toPhone,'"2"','"3"'],[toPhone,backToPc,'"3"','"4"']]) {
    calls.length = 0
    const progress = []
    assert.equal(await api.sendIncrementalGarden(code,rev,next,await api.gardenSyncFingerprint(next),
      (count,total) => progress.push([count,total])),target)
    assert.deepEqual(progress,[[0,1],[1,1]])
    assert.equal(blocks('PUT','3').length,1)
    assert.ok(blocks('PUT','3')[0].bytes < 1024,'unchanged photos must not leave the sender')
    assert.deepEqual(copy((await api.fetchLinkedGarden(code,rev,{localGarden:base})).garden),next)
    assert.equal(blocks('GET','3').length,1,'unchanged photos must not traverse the network to the receiver')
  }
  versionMode=''
  tamperManifest=true
  await assert.rejects(api.fetchLinkedGarden(code,'"3"',{localGarden:toPhone}),/could not be verified/)
  tamperManifest=false
  assert.deepEqual(copy((await api.fetchLinkedGarden(code)).garden),backToPc,'a new device still gets every photo')
  assert.equal(await api.sendIncrementalGarden(code,'"3"',toPc,await api.gardenSyncFingerprint(toPc)),null)
  const fails = {...backToPc,gardenNotes:[...backToPc.gardenNotes,{title:'Not committed'}]}
  failCommit = true
  await assert.rejects(api.sendIncrementalGarden(code,'"4"',fails,await api.gardenSyncFingerprint(fails)),/send the garden changes/)
  failCommit = false
  assert.deepEqual(copy((await api.fetchLinkedGarden(code)).garden),backToPc,'a failed commit leaves the complete previous garden available')
  db.exec('UPDATE block_upload SET touched = 0')
  const deleted = {...backToPc, plantStories:[], gardenNotes:backToPc.gardenNotes.map(({ title }) => ({ title }))}
  assert.equal(await api.sendIncrementalGarden(code,'"4"',deleted,await api.gardenSyncFingerprint(deleted)),'"5"')
  assert.deepEqual(copy((await api.fetchLinkedGarden(code,'"4"',{localGarden:backToPc})).garden),deleted)
  assert.ok(db.prepare('SELECT SUM(length(data)) AS bytes FROM blocks').get().bytes < 4096,'old photo blobs are cleaned up')
  const legacyBatch = { id:'bokashi-batch', setupId:'bokashi', started:'2026-12-15', materials:'scraps' }
  const fullness = { fillLevelPercent:0, fillLevelRecordedOn:'2026-12-18' }
  const compost = { setups:[{ id:'bokashi', name:'Bokashi', method:'Bokashi', location:'', continuous:false }],
    batches:[{ ...legacyBatch, ...fullness }], entries:[], transfers:[], applications:[] }
  const estimate = { ...deleted, compost }
  calls.length = 0
  assert.equal(await api.sendIncrementalGarden(code,'"5"',estimate,await api.gardenSyncFingerprint(estimate)),'"6"')
  assert.equal(blocks('PUT','3').length,1,'only compost changed')
  assert.deepEqual(copy((await phone.fetchLinkedGarden(code,'"5"',{localGarden:deleted})).garden),estimate,'an explicit zero estimate and date survive transfer')
  const cleared = { ...estimate, compost:{ ...compost, batches:[legacyBatch] } }
  calls.length = 0
  assert.equal(await phone.sendIncrementalGarden(code,'"6"',cleared,await phone.gardenSyncFingerprint(cleared)),'"7"')
  assert.equal(blocks('PUT','3').length,1,'clearing an estimate changes only compost')
  assert.deepEqual(copy((await api.fetchLinkedGarden(code,'"6"',{localGarden:estimate})).garden),cleared,'clearing removes both fields without losing the batch')
  console.log('Incremental sync passed: migration, both directions with a single small note block, fresh join, stale revision, corrupted manifest, and photo removal.')
})().catch(error => { console.error(error); process.exitCode=1 })
