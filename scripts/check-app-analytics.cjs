const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const app = 'https://rikki-leew.github.io/project-greenbook/'
const vendor = 'https://static.cloudflareinsights.com/beacon.min.js'
const readScript = path => fs.readFileSync(path, 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1]
function node() {
  return { attributes: {}, setAttribute(key, value) { this.attributes[key] = value } }
}

const loader = readScript('index.html')
function openApp({ address = app, referrer = '', navigator = {}, doNotTrack = '', embedded = false, hashAfterLaunch = '', appendThrows = false } = {}) {
  const frames = []
  const events = []
  const window = { doNotTrack, addEventListener(name, fn, options) { events.push({ name, fn, options }) } }
  window.top = embedded ? {} : window
  const location = new URL(address)
  const document = {
    referrer,
    createElement(type) { assert.equal(type, 'iframe'); return node() },
    body: { appendChild(frame) { if (appendThrows) throw new Error('blocked'); frames.push(frame) } },
  }
  vm.runInNewContext(loader, { window, navigator, location, document, URL })
  if (hashAfterLaunch) location.hash = hashAfterLaunch
  assert.ok(events.every(event => event.name === 'load' && event.options.once))
  events.forEach(event => event.fn())
  return frames
}

const [direct] = openApp({ hashAfterLaunch: '#record-private-photo?title=synthetic' })
assert.equal(direct.src, '/project-greenbook/metrics/open.html')
assert.equal(direct.attributes.sandbox, 'allow-scripts allow-same-origin')
assert.equal(direct.referrerPolicy, 'origin')
assert.equal(direct.hidden, true)
assert.equal(openApp({ referrer: 'https://gardenofmine.app/?secret=synthetic#private' })[0].src,
  '/project-greenbook/metrics/from-homepage.html')
assert.equal(openApp({ referrer: 'https://www.gardenofmine.app/' })[0].src,
  '/project-greenbook/metrics/from-homepage.html')
assert.equal(openApp({ referrer: 'https://gardenofmine.app.other.example/' })[0].src, direct.src)
for (const address of [app + '?', app + '#', app + '?activation=synthetic', app + '#garden=synthetic',
  'https://example.org/project-greenbook/', 'https://rikki-leew.github.io/', app + 'index.html']) {
  assert.equal(openApp({ address }).length, 0, address)
}
assert.equal(openApp({ navigator: { globalPrivacyControl: true } }).length, 0)
assert.equal(openApp({ navigator: { doNotTrack: '1' } }).length, 0)
assert.equal(openApp({ doNotTrack: 'yes' }).length, 0)
assert.equal(openApp({ embedded: true }).length, 0)
assert.equal(openApp({ appendThrows: true }).length, 0)

function runMetrics(page, options = {}) {
  const scripts = []
  const window = {}
  window.parent = options.direct ? window : {}
  const location = new URL(options.address ?? app + 'metrics/' + page)
  vm.runInNewContext(readScript('public/metrics/' + page), { window, location, document: {
    referrer: options.referrer ?? 'https://rikki-leew.github.io/',
    createElement(type) { assert.equal(type, 'script'); return node() },
    head: { appendChild(script) { scripts.push(script) } },
  } })
  return scripts
}
for (const page of ['open.html', 'from-homepage.html']) {
  const [script] = runMetrics(page)
  assert.equal(script.src, vendor)
  assert.equal(script.type, 'module')
  assert.equal(script.crossOrigin, 'anonymous')
  assert.equal(script.referrerPolicy, 'origin')
  assert.match(script.integrity, /^sha384-[A-Za-z0-9+/]{64}$/)
  assert.deepEqual(Object.keys(JSON.parse(script.attributes['data-cf-beacon'])), ['token', 'spa'])
  assert.equal(JSON.parse(script.attributes['data-cf-beacon']).spa, false)
  assert.match(JSON.parse(script.attributes['data-cf-beacon']).token, /^[a-f0-9]{32}$/)
  assert.equal(runMetrics(page, { direct: true }).length, 0)
  assert.equal(runMetrics(page, { referrer: app + '?private' }).length, 0)
  assert.equal(runMetrics(page, { address: app + 'metrics/' + page + '#private' }).length, 0)
  const file = fs.readFileSync('public/metrics/' + page, 'utf8')
  assert.match(file, /<body><\/body>/)
  assert.match(file, /default-src 'none'; script-src 'unsafe-inline' https:\/\/static.cloudflareinsights.com; connect-src https:\/\/cloudflareinsights.com/)

}
console.log('Analytics checks passed: exact public launch, GPC/DNT, two fixed channel buckets, restricted frame, origin referrer, and pinned non-SPA beacon.')
