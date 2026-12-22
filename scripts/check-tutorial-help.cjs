const assert = require('node:assert/strict')
const fs = require('node:fs')
const page = fs.readFileSync('public/Garden-help-videos.html','utf8')
const script = fs.readFileSync('public/help-videos.js','utf8')
const tour = fs.readFileSync('public/Garden-tour-Sprig.html','utf8')
const offline = fs.readFileSync('garden-sync/offlineShell.ts','utf8')
const expected = [["01","When-to-Sow-Tomatoes"],["02","Map"],["03","What-Can-I-Plant-Here"],["04","Plant-Story"],["05","Quick-Harvest"],["06","Sprig-Harvest-Comparison"],["07","Quick-Note"],["08","Investigate-a-Note"],["09","Compare-Plant-Stories"],["10","Growing-Recipe"],["11","Compost"],["12","Succession-Planning"],["13","Garden-Almanac"],["14","Garden-Trials"],["15","Search-Your-Garden"]]
const found = [...script.matchAll(/\['(\d{2})', '[^']+', '([^']+)',/g)].map(r => [r[1],r[2]]).sort((a,b)=>a[0].localeCompare(b[0]))
assert.deepEqual(found,expected)
assert.match(page, /<meta name="robots" content="noindex,follow">/)
assert.match(page, /<video id="tutorial-video" controls playsinline preload="metadata"/)
assert.doesNotMatch(page, /<video[^>]+(?:\bsrc=|\bautoplay\b)/)
assert.doesNotMatch(page, /\.mp4\b/)
assert.match(script,/video\.src = currentFile/)
assert.match(script,/video\.removeAttribute\('src'\)/)
assert.match(script,/help-videos\/GOM-/)
assert.match(offline,/name\.startsWith\('assets\/'\)/)
assert.doesNotMatch(offline,/help-videos|\.mp4/)
assert.match(tour,/data-help-videos href="Garden-help-videos\.html"/)
assert.match(tour,/gom-help-pause/)
assert.match(page,/id="restart"/)
assert.match(page,/id="back-ten"/)
assert.match(page,/id="forward-ten"/)
for (const value of [0.5,0.75,1,1.25,1.5]) assert.ok(page.includes('value="'+value+'"'))
for (const [number, slug] of expected) {
  const src = 'public/help-videos/GOM-' + number + '-' + slug + '.mp4'
  if (process.env.GOM_REQUIRE_TUTORIAL_MEDIA === '1') {
    assert(fs.statSync(src).size > 30_000, 'Missing or empty tutorial: ' + src)
  }
}
if (fs.existsSync('dist/garden-offline.js')) {
  const shell = fs.readFileSync('dist/garden-offline.js','utf8')
  assert.doesNotMatch(shell,/help-videos|\.mp4/)
}
console.log('Tutorials: 15 known local clips, lazy single player, required controls, noindex, tour integration and precache exclusions passed.')

