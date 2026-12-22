const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function load(file, requireStub) {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const context = { exports: {}, require: requireStub }
  vm.runInNewContext(outputText, context)
  return context.exports
}

const { makeGardenSyncReceipt } = load('src/services/gardenSyncReceipt.ts', () => {})
const baseGarden = {
  tag: 'base', plantStories: [{ photoUrls: ['plant'], photoMetadata: [{ photoUrl: 'plant' }] }],
  events: [{ photoUrls: ['journal'] }], harvests: [],
  gardenNotes: [{ observationUpdates: [{ photoUrls: ['note', ''] }] }],
  galleryPhotos: [{ photoUrl: 'gallery' }],
  gardenMapFeatures: [{ id:'property-area' }],
  growingPlaces: [{ mapFootprint:{}, layoutMapFeatures:[{ id:'bird-bath' }] }, { name:'not mapped' }],
}
const changedGarden = { ...baseGarden, tag: 'changed', gardenNotes: [...baseGarden.gardenNotes, {}] }
const counts = makeGardenSyncReceipt(baseGarden, '"1"', '2026-12-17T03:00:00Z')
assert.equal(counts.photoAttachments, 4)
assert.equal(counts.journalEntries, 1)
assert.equal(counts.gardenNotes, 1)
assert.equal(counts.mapFeatures, 2)
assert.equal(counts.mappedPlaces, 1)

function fixture({ local = baseGarden, incoming, rejectCommit = false, interruptReceive = false, failFetch = false, failSend = false, holdFetch = false, automatic = false, unlinked = false } = {}) {
  let cursor = 0
  let displayed = local
  let link = unlinked ? undefined : { id:'link', code:'fixture-not-a-real-code', revision:'"1"', fingerprint:'base' }
  let focused = false
  const slots = []
  const commits = []
  const backups = []
  const sendBases = []
  let checkRevision = null
  const statuses = []
  let calls = 0
  let unlinks = 0
  let aborts = 0
  let interval
  let effectStarted = false
  let now = Date.now()
  class FixtureDate extends Date { static now() { return now } }
  const mockReact = {
    useRef(value) { const pos = cursor++; return slots[pos] ?? (slots[pos] = {current:value}) },
    useState(value) {
      const pos = cursor++
      const slot = slots[pos] ?? (slots[pos] = {value:typeof value === 'function' ? value() : value})
      return [slot.value, next => { slot.value = next; if (typeof next === 'string') statuses.push(next) }]
    },
    useLayoutEffect(fn) { fn() },
    useEffect(fn) { if (automatic && !effectStarted) { effectStarted = true; fn() } },
  }
  const mocked = {
    react: mockReact,
    '../services/backup': {downloadGardenBackup: garden => backups.push(garden)},
    '../services/gardenSyncReceipt': { makeGardenSyncReceipt },
    '../services/gardenSyncWeather': load('src/services/gardenSyncWeather.ts', () => {}),
    '../services/gardenSyncNickname': {reconcileGardenNickname:async () => undefined,sameNickname:() => true},
    '../utils/gardenNickname': load('src/utils/gardenNickname.ts', () => {}),
    '../services/gardenSync': {
      gardenSyncEnabled: true,
      gardenSyncFingerprint: async data => data.tag,
      describeGardenSyncSnapshot: async data => ({fingerprint:data.tag,partCount:1}),
      matchesGardenSyncBaseline: async (_data, fp, baseline) => fp === baseline,
      fetchLinkedGarden: async (_code, _revision, callbacks) => {
        calls++
        if (failFetch) throw new Error('The garden download stopped.')
        if (holdFetch) return new Promise((_, reject) => callbacks.signal.addEventListener('abort', () => {
          aborts++
          reject(callbacks.signal.reason)
        }, { once:true }))
        if (_revision === '"2"') return checkRevision ? {garden:incoming,revision:checkRevision} : null
        if (!incoming) return null
        if (interruptReceive) {
          callbacks.onProgress(0, 2)
          callbacks.onProgress(1, 2)
          callbacks.onRetry({stage:'part',part:2,nextAttempt:2})
          callbacks.onProgress(2, 2)
        }
        return {garden:incoming,revision:'"2"'}
      },
      sendLinkedGarden: async (_code, _revision, _data, _fingerprint, _pilotCode, progress, retry) => {
        sendBases.push(_revision)
        retry({stage:'part',part:1,nextAttempt:2})
        if (failSend) throw new TypeError('Offline')
        progress(1)
        retry({stage:'finish',part:1,nextAttempt:2})
        return _revision === '"2"' ? '"3"' : '"2"'
      },
      commitGardenSync: async (_stamp, _old, next, data) => {
        if (rejectCommit) return false
        commits.push({next,data}); link = next; return true
      },
    },
    '../services/sprigDatabase': {
      sprigDatabase: {gardenLinks:{get:async () => link, delete:async () => { unlinks++; link = undefined }},gardenSnapshots:{get:async () => ({gardenData:local,updatedAt:'initial'})}},
    },
    '../services/storage': { waitForPendingGardenSaves: async () => {} },
  }
  const { outputText } = ts.transpileModule(fs.readFileSync('src/hooks/useGardenSync.ts','utf8'), {
    compilerOptions: {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  })
  const context = {
    exports: {}, require: name => mocked[name], navigator:{onLine:true},
    AbortController, Date:FixtureDate,
    window:{setInterval:fn=>{interval=fn;return 1},addEventListener:()=>{},removeEventListener:()=>{}},
    clearInterval:()=>{},
    localStorage:{getItem:() => null,setItem:()=>{}}, document:{hidden:false,querySelector:() => null,activeElement:{matches:() => focused},
      addEventListener:()=>{},removeEventListener:()=>{}},
  }
  vm.runInNewContext(outputText, context)
  const render = () => { cursor = 0; return context.exports.default(displayed, true, next => { displayed = next }) }
  return { render, commits, statuses, backups, sendBases, advanceRemote: () => {checkRevision='"3"'}, focus:() => {focused=true}, displayed:() => displayed,
    stats:()=>({calls,unlinks,aborts}), advance:ms=>{now+=ms}, tick:()=>interval() }
}

;(async () => {
  const idle = fixture()
  await idle.render().syncNow()
  assert.ok(idle.render().lastChecked)
  assert.equal(idle.commits.length,0)
  assert.equal(idle.render().link.lastSent,undefined)

  const sent = fixture({local:changedGarden})
  await sent.render().syncNow()
  assert.equal(sent.render().link.lastSent.revision,'"2"')
  assert.equal(sent.render().link.lastSent.gardenNotes,2)
  assert.equal(sent.render().link.lastSent.photoAttachments,4)
  assert.equal(sent.render().link.lastReceived,undefined)

  assert.ok(sent.statuses.some(value => /Sending garden changes.*0 of 1 parts sent/.test(value)))
  assert.ok(sent.statuses.some(value => /Retrying upload part 1.*0 of 1 parts sent/.test(value)))
  assert.ok(sent.statuses.some(value => /All parts sent.*1 of 1 parts sent/.test(value)))
  assert.ok(sent.statuses.some(value => /Retrying the final sync step.*1 of 1 parts sent/.test(value)))
  const failedSend = fixture({local:changedGarden,failSend:true})
  await failedSend.render().syncNow()
  assert.equal(failedSend.displayed(),changedGarden)
  assert.equal(failedSend.render().link.lastSent,undefined)
  assert.match(failedSend.render().status,/0 of 1 parts sent.*Your changes are still saved here/)

  const received = fixture({incoming:changedGarden})
  await received.render().syncNow()
  assert.equal(received.displayed(),changedGarden)
  assert.equal(received.render().link.lastReceived.gardenNotes,2)
  assert.equal(received.render().link.lastSent,undefined)

  const recovered = fixture({incoming:changedGarden,interruptReceive:true})
  await recovered.render().syncNow()
  assert.ok(recovered.statuses.some(value => /Retrying download part 2.*1 of 2 parts received/.test(value)))
  assert.match(recovered.statuses.at(-1), /received and saved/)
  assert.equal(recovered.render().busy, false)
  assert.equal(recovered.render().link.lastReceived.revision, '"2"')

  const failed = fixture({incoming:changedGarden,rejectCommit:true})
  await failed.render().syncNow()
  assert.equal(failed.displayed(),baseGarden)
  assert.equal(failed.render().link.lastReceived,undefined)

  const editing = fixture()
  editing.focus()
  await editing.render().syncNow()
  assert.equal(editing.render().lastChecked,undefined)
  assert.match(editing.render().status,/Finish editing/)
  const settle = () => new Promise(resolve => setImmediate(resolve))
  const backoff = fixture({ automatic:true, failFetch:true })
  backoff.render()
  await settle()
  assert.equal(backoff.stats().calls,1)
  assert.match(backoff.render().status,/Automatic retry in about 1 minute/)
  backoff.advance(15_000)
  backoff.tick()
  await settle()
  assert.equal(backoff.stats().calls,1)
  await backoff.render().syncNow()
  assert.equal(backoff.stats().calls,2)
  assert.match(backoff.render().status,/Automatic retry in about 2 minutes/)

  const stopping = fixture({ holdFetch:true })
  const transfer = stopping.render().syncNow()
  await settle()
  assert.equal(stopping.stats().calls,1)
  stopping.render().disconnect()
  await transfer
  assert.equal(stopping.stats().aborts,1)
  assert.equal(stopping.stats().unlinks,1)
  assert.equal(stopping.commits.length,0)
  assert.equal(stopping.displayed(),baseGarden)
  assert.match(stopping.render().status,/unlinked.*still here/)

  const conflict = fixture({ automatic:true, local:changedGarden, incoming:{...baseGarden,tag:'linked-edits'} })
  conflict.render()
  await settle()
  assert.equal(conflict.stats().calls,1)
  assert.match(conflict.render().status,/Both devices changed/)
  conflict.advance(15000)
  conflict.tick()
  await settle()
  assert.equal(conflict.stats().calls,1)

  const linkedEdits = {...baseGarden,tag:'linked-edits'}
  const keepLocal = fixture({local:changedGarden,incoming:linkedEdits})
  await keepLocal.render().syncNow()
  assert.ok(keepLocal.render().conflict)
  await keepLocal.render().resolveSyncConflict('local')
  assert.equal(keepLocal.commits.length,0)
  keepLocal.render().backupSyncConflict('local')
  assert.deepEqual(keepLocal.backups,[linkedEdits])
  await keepLocal.render().resolveSyncConflict('local')
  assert.deepEqual(keepLocal.sendBases,['"2"'],'send only over the reviewed linked version')
  assert.equal(keepLocal.displayed(),changedGarden)
  assert.equal(keepLocal.render().link.lastSent.revision,'"3"')
  assert.equal(keepLocal.render().conflict,undefined)

  const takeLinked = fixture({local:changedGarden,incoming:linkedEdits})
  await takeLinked.render().syncNow()
  takeLinked.render().backupSyncConflict('linked')
  assert.deepEqual(takeLinked.backups,[changedGarden])
  await takeLinked.render().resolveSyncConflict('linked')
  assert.equal(takeLinked.displayed(),linkedEdits)
  assert.equal(takeLinked.render().link.lastReceived.revision,'"2"')
  assert.equal(takeLinked.sendBases.length,0)

  const stale = fixture({local:changedGarden,incoming:linkedEdits})
  await stale.render().syncNow()
  stale.render().backupSyncConflict('local')
  stale.advanceRemote()
  await stale.render().resolveSyncConflict('local')
  assert.equal(stale.commits.length,0)
  assert.equal(stale.sendBases.length,0)
  assert.match(stale.render().status,/changed after you reviewed it/)
  const wrongCode = fixture({ unlinked:true })
  await wrongCode.render().connect('start','gom1-'+'a'.repeat(64))
  assert.match(wrongCode.render().status,/That is a garden link code/)
  assert.equal(wrongCode.stats().calls,0)
  console.log('Unlink cancellation, retry backoff, conflict pause, and startup link-code checks passed.')
  console.log('Sync receipt checks passed: no-op check, sent, committed receive, failed commit, editing guard and attachment counts.')
})().catch(err => {console.error(err);process.exitCode=1})
