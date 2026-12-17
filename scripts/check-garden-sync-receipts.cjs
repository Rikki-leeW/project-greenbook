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

function fixture({ local = baseGarden, incoming, rejectCommit = false, interruptReceive = false } = {}) {
  let cursor = 0
  let displayed = local
  let link = { id:'link', code:'fixture-not-a-real-code', revision:'"1"', fingerprint:'base' }
  let focused = false
  const slots = []
  const commits = []
  const statuses = []
  const mockReact = {
    useRef(value) { const pos = cursor++; return slots[pos] ?? (slots[pos] = {current:value}) },
    useState(value) {
      const pos = cursor++
      const slot = slots[pos] ?? (slots[pos] = {value:typeof value === 'function' ? value() : value})
      return [slot.value, next => { slot.value = next; if (typeof next === 'string') statuses.push(next) }]
    },
    useLayoutEffect(fn) { fn() }, useEffect() {},
  }
  const mocked = {
    react: mockReact,
    '../services/backup': {},
    '../services/gardenSyncReceipt': { makeGardenSyncReceipt },
    '../services/gardenSync': {
      gardenSyncEnabled: true,
      gardenSyncFingerprint: async data => data.tag,
      describeGardenSyncSnapshot: async data => ({fingerprint:data.tag,partCount:1}),
      matchesGardenSyncBaseline: async (_data, fp, baseline) => fp === baseline,
      fetchLinkedGarden: async (_code, _revision, callbacks) => {
        if (!incoming) return null
        if (interruptReceive) {
          callbacks.onProgress(0, 2)
          callbacks.onProgress(1, 2)
          callbacks.onRetry({stage:'part',part:2,nextAttempt:2})
          callbacks.onProgress(2, 2)
        }
        return {garden:incoming,revision:'"2"'}
      },
      sendLinkedGarden: async () => '"2"',
      commitGardenSync: async (_stamp, _old, next, data) => {
        if (rejectCommit) return false
        commits.push({next,data}); link = next; return true
      },
    },
    '../services/sprigDatabase': {
      sprigDatabase: {gardenLinks:{get:async () => link},gardenSnapshots:{get:async () => ({gardenData:local,updatedAt:'initial'})}},
    },
    '../services/storage': { waitForPendingGardenSaves: async () => {} },
  }
  const { outputText } = ts.transpileModule(fs.readFileSync('src/hooks/useGardenSync.ts','utf8'), {
    compilerOptions: {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  })
  const context = {
    exports: {}, require: name => mocked[name], navigator:{onLine:true},
    localStorage:{getItem:() => null}, document:{hidden:false,querySelector:() => null,activeElement:{matches:() => focused}},
  }
  vm.runInNewContext(outputText, context)
  const render = () => { cursor = 0; return context.exports.default(displayed, true, next => { displayed = next }) }
  return { render, commits, statuses, focus:() => {focused=true}, displayed:() => displayed }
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
  console.log('Sync receipt checks passed: no-op check, sent, committed receive, failed commit, editing guard and attachment counts.')
})().catch(err => {console.error(err);process.exitCode=1})
