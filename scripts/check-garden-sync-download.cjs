
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

const fixtureSource = fs.readFileSync('src/services/gardenSync.ts', 'utf8')
  .replaceAll('import.meta.env.VITE_GARDEN_SYNC_ENDPOINT', "'https://fixture.invalid/'")
const { outputText } = ts.transpileModule(fixtureSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})
const abort = () => new DOMException('Fetch is aborted', 'AbortError')
const manifest = (count = 3) => response(200, { ETag:'"15"', 'X-Garden-Chunks':String(count) })
function response(status, headers = {}, body = async () => new ArrayBuffer(0)) {
  return { status, ok:status >= 200 && status < 300, headers:new Headers(headers), arrayBuffer:body }
}
function packet(index, fails = false) {
  return response(200, {}, async () => {
    if (fails) throw abort()
    const bytes = new Uint8Array(32)
    bytes[12] = index
    return bytes.buffer
  })
}
function setup(fetch, refuseDecrypt = false) {
  const appended = []
  const sandbox = {
    require: name => name === './gardenSyncParts' ? {
      gardenPartLimit: 256,
      gardenPartsReader: () => ({ append: x => appended.push(x), finish: () => ({ parts: appended.slice() }) }),
    } : {},
    exports: {},
    URL, URLSearchParams, Headers, AbortController, DOMException, TextEncoder, TextDecoder,
    TypeError, Error, fetch,
    setTimeout: (fn, ms) => setTimeout(fn, ms < 2000 ? 0 : ms), clearTimeout,
    crypto: { subtle: {
      digest: async () => new ArrayBuffer(32),
      importKey: async () => ({}),
      decrypt: async (_params, _key, bytes) => {
        if (refuseDecrypt) throw new DOMException('No authentication', 'OperationError')
        return new Uint8Array(bytes)[0]
      },
    } },
  }
  vm.runInNewContext(outputText, sandbox)
  return { download: sandbox.exports.fetchLinkedGarden, appended }
}

;(async () => {
  const code = 'gom1-' + 'a'.repeat(64)
  const requests = []
  const progress = []
  const retries = []
  let manifestAttempts = 0
  let partAttempts = 0
  const recovered = setup(async (url, init) => {
    const part = url.searchParams.get('part')
    requests.push(part ?? 'manifest')
    if (part === null) {
      if (!manifestAttempts++) throw abort()
      return manifest()
    }
    assert.equal(init.headers['If-Match'], '"15"')
    return packet(Number(part), part === '1' && !partAttempts++)
  })
  const result = await recovered.download(code, '"14"', {
    onProgress: (count, total) => progress.push([count,total]),
    onRetry: value => retries.push([value.stage,value.part ?? null,value.nextAttempt]),
  })
  assert.equal(result.revision, '"15"')
  assert.deepEqual(recovered.appended, [0,1,2])
  assert.deepEqual(requests, ['manifest','manifest','0','1','1','2'])
  assert.deepEqual(progress, [[0,3],[1,3],[2,3],[3,3]])
  assert.deepEqual(retries, [['manifest',null,2],['part',2,2]])

  let versionCalls = 0
  const stale = setup(async url => {
    versionCalls++
    return url.searchParams.has('part') ? response(412) : manifest(1)
  })
  await assert.rejects(stale.download(code), /garden changed/)
  assert.equal(versionCalls, 2)
  assert.equal(stale.appended.length, 0)

  let cryptoCalls = 0
  const wrong = setup(async url => {
    cryptoCalls++
    return url.searchParams.has('part') ? packet(0) : manifest(1)
  }, true)
  await assert.rejects(wrong.download(code), { name:'OperationError' })
  assert.equal(cryptoCalls, 2)
  assert.equal(wrong.appended.length, 0)

  let retriesExhausted = 0
  const failed = setup(async url => {
    if (!url.searchParams.has('part')) return manifest(1)
    retriesExhausted++
    return packet(0, true)
  })
  await assert.rejects(failed.download(code), /Download stopped at part 1.*local garden is unchanged/)
  assert.equal(retriesExhausted, 3)
  assert.equal(failed.appended.length, 0)
  console.log('Garden receive tests passed: network abort, body abort, per-part progress, bounded retries and no retry across version or authenticity failures.')
})().catch(error => { console.error(error); process.exitCode = 1 })
