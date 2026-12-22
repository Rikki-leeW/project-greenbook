'use strict'
const topics = [
  ['Plan and map', [
    ['01', 'When to Sow: tomatoes', 'When-to-Sow-Tomatoes', 'Search for Tomato, read the monthly window for your climate, then check growing and harvest timing.'],
    ['02', 'Draw on the garden map', 'Map', 'Open the map and sketch a growing area in an example garden.'],
    ['03', 'What can I plant here?', 'What-Can-I-Plant-Here', 'Select a growing place and see suggestions for that spot and season.'],
    ['12', 'Plan a succession sowing', 'Succession-Planning', 'Use planting and soil care to plan what will go in the space next.'],
  ]],
  ['Record what happens', [
    ['04', 'Start a Plant Story', 'Plant-Story', 'Record the crop, variety, quantity, date, starting method and growing place.'],
    ['05', 'Log a quick harvest', 'Quick-Harvest', 'Save a measured harvest even when you don’t already have a Plant Story.'],
    ['07', 'Save a quick observation', 'Quick-Note', 'Save something you noticed first, then add details when you have time.'],
  ]],
  ['Learn from your garden', [
    ['06', 'Compare two harvests with Sprig', 'Sprig-Harvest-Comparison', 'Open Sprig’s comparison and read what the two recorded amounts can and can’t tell you.'],
    ['08', 'Investigate an observation', 'Investigate-a-Note', 'Start with a garden note and follow up on something you want to understand.'],
    ['09', 'Compare Plant Stories', 'Compare-Plant-Stories', 'Choose two Plant Stories and see their records side by side.'],
    ['13', 'Look back in the Garden Almanac', 'Garden-Almanac', 'Find related records grouped around a subject and follow them to the originals.'],
    ['14', 'Start a garden trial', 'Garden-Trials', 'Set up a trial so you can keep track of what you change and what happens.'],
    ['15', 'Search your garden', 'Search-Your-Garden', 'Find a record by keyword and open it without hunting through every section.'],
  ]],
  ['Soil and compost', [
    ['10', 'Save a growing recipe', 'Growing-Recipe', 'Record the ingredients in a mix so you can use it again.'],
    ['11', 'Manage a compost batch', 'Compost', 'Follow a batch in the compost section and record what happened.'],
  ]],
]
const byId = id => document.getElementById(id)
const element = (tag, text, className) => {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (className) node.className = className
  return node
}
const panel = byId('player-panel'), title = byId('selected-title'), summary = byId('selected-summary')
const video = byId('tutorial-video'), player = byId('play-toggle'), speed = byId('speed'), status = byId('playback-status')
const restart = byId('restart'), back = byId('back-ten'), next = byId('forward-ten'), retry = byId('retry-video')
const buttons = [player, speed, restart, back, next]
let currentFile = '', selected = null
const onEmbed = window.parent !== window && (location.protocol === 'https:' || location.protocol === 'http:')
const post = payload => { if (onEmbed) window.parent.postMessage(payload, location.origin) }
function setReady(ready) { buttons.forEach(button => { button.disabled = !ready }) }
function loadClip() {
  video.pause()
  retry.hidden = true
  setReady(false)
  status.textContent = ''
  player.textContent = 'Play'
  video.src = currentFile
  video.load()
}
for (const [group, clips] of topics) {
  const section = element('section', '', 'topic')
  const heading = element('h2', group)
  const list = element('ul', '', 'clips')
  for (const [number, label, file, detail] of clips) {
    const li = element('li')
    const button = element('button', '', 'clip')
    button.type = 'button'
    button.setAttribute('aria-pressed','false')
    button.append(element('span', number + '. ' + label, 'clip-title'), element('span', detail, 'clip-detail'))
    button.addEventListener('click', () => {
      if (selected !== button) {
        selected?.setAttribute('aria-pressed','false')
        selected = button
        selected.setAttribute('aria-pressed','true')
        currentFile = 'help-videos/GOM-' + number + '-' + file + '.mp4'
        title.textContent = number + '. ' + label
        summary.textContent = detail
        panel.hidden = false
        loadClip()
      }
      title.focus()
      title.scrollIntoView({ block: 'nearest' })
    })
    li.append(button)
    list.append(li)
  }
  section.append(heading,list)
  byId('video-library').append(section)
}
video.addEventListener('loadedmetadata', () => {
  setReady(true)
  setSpeed()
})
video.addEventListener('error',()=>{
  if (!currentFile) return
  setReady(false)
  retry.hidden = false
  status.textContent = navigator.onLine
    ? 'This video isn’t available right now. Try it again or choose another video.'
    : 'You’re offline. Reconnect to watch videos, or return to the tour.'
})
video.addEventListener('play', () => { player.textContent = 'Pause' })
for (const event of ['pause','ended']) video.addEventListener(event, () => { player.textContent = 'Play' })
player.addEventListener('click', async () => {
  if (!video.paused) { video.pause(); return }
  try { await video.play() }
  catch { if (!video.error) status.textContent = 'Use the Play button inside the video if your browser blocks this control.' }
})
function jump(seconds) {
  if (Number.isFinite(video.duration)) video.currentTime = Math.min(Math.max(0,seconds),video.duration)
}
restart.addEventListener('click',()=>jump(0))
back.addEventListener('click',()=>jump(video.currentTime-10))
next.addEventListener('click',()=>jump(video.currentTime+10))
function setSpeed() {
  const rate = Number(speed.value)
  try {
    video.playbackRate = rate
    if (Math.abs(video.playbackRate-rate) > .01) throw Error('Unsupported speed')
    status.textContent = ''
  } catch { status.textContent = 'This browser doesn’t support that speed. You can still pause and jump back.' }
}
speed.addEventListener('change',setSpeed)
retry.addEventListener('click',loadClip)
byId('back-to-list').addEventListener('click', () => {
  video.pause()
  const target = selected
  selected = null
  currentFile = ''
  video.removeAttribute('src')
  video.load()
  panel.hidden = true
  target?.setAttribute('aria-pressed','false')
  target?.focus()
})
function embeddedLink(event,payload) {
  if (!onEmbed || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  video.pause()
  post(payload)
}
byId('back-to-tour').addEventListener('click', event => embeddedLink(event,{type:'gom-help-show',view:'tour'}))
byId('back-to-garden').addEventListener('click', event => embeddedLink(event,{type:'gom-tour-navigate',page:'gate',anchor:''}))
if (onEmbed) {
  let pending = 0, oldHeight = 0
  const reportHeight = () => {
    if (pending) return
    pending = requestAnimationFrame(() => {
      pending = 0
      const height = Math.ceil(document.body.getBoundingClientRect().height)
      if (height > 0 && oldHeight !== height) { oldHeight = height; post({type:'gom-tour-height',height}) }
    })
  }
  if ('ResizeObserver' in window) new ResizeObserver(reportHeight).observe(document.body)
  window.addEventListener('resize',reportHeight)
  window.addEventListener('load',reportHeight)
  reportHeight()
}

