const assert = require('node:assert/strict')
const fs = require('node:fs')

const origin = 'https://rikki-leew.github.io/'
const app = origin + 'project-greenbook/'
const index = fs.readFileSync('index.html', 'utf8')
assert.match(index, /<title>Garden of Mine \(GOM\) \| Garden Planner, Map &amp; Journal<\/title>/)
assert.match(index, /name="description" content="[^"]+"/)
assert.match(index, /name="robots" content="noindex,follow"/)
assert.ok(index.includes('rel="canonical" href="' + app + '"'))
assert.ok(index.includes('property="og:url" content="' + app + '"'))
assert.ok(index.includes('property="og:image" content="' + app + 'icons/gom-512.png"'))
assert.ok(index.includes('href="%BASE_URL%manifest.webmanifest"'))
assert.match(index, /<noscript>[\s\S]*?<main>[\s\S]*?<h1>Garden of Mine<\/h1>[\s\S]*?<\/noscript>/)
const manifest = JSON.parse(fs.readFileSync('public/manifest.webmanifest', 'utf8'))
for (const field of ['id', 'start_url', 'scope']) assert.equal(new URL(manifest[field], app).href, app)
assert.equal(manifest.display, 'standalone')
assert.ok(manifest.icons.some(icon => icon.src === 'icons/gom-512.png' && icon.sizes === '512x512'))
for (const file of ['Garden-tour-Sprig.html', 'metrics/open.html', 'metrics/from-homepage.html']) {
  assert.match(fs.readFileSync('public/' + file, 'utf8'), /<meta name="robots" content="noindex,(?:no)?follow">/)
}
assert.equal(fs.existsSync('public/sitemap.xml'), false, 'Keep the beta app out of public sitemaps')
console.log('Public metadata, canonical, share image, noindex guards, non-JS signpost and installed-app identity checks passed.')
