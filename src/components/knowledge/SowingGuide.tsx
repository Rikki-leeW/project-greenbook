import { useLayoutEffect, useRef, useState } from 'react'
import type { GardenData, GardenPlan, StartMethod } from '../../types'
import { getHarvestEstimate, getHarvestReadiness, harvestEstimateEntries } from '../../data/harvestEstimates'
import { climates, months, seedStarting, seedStartingSource, sowingRows, sowingSource, windowMonths } from '../../data/sowingWindows'
import './field-guide.css'

type GuideEntry = { name: string; category: string; aliases: readonly string[]; windows?: readonly string[] }
const key = (name: string) => name.trim().toLowerCase().replace(/[-’']/g, ' ').replace(/\s+/g, ' ')
const entries = new Map<string, GuideEntry>()
for (const [name, , aliases = []] of harvestEstimateEntries) {
  entries.set(key(name), { name, aliases, category: 'Food crops' })
}
const alternateNames: Record<string, string> = {
  Amaranth: 'Leaf amaranth', Artichoke: 'Globe artichoke', Cress: 'Garden cress',
  Collards: 'Collard greens', 'Corn Salad': 'Corn salad', Potatoes: 'Potato',
}
for (const [name, category, ...windows] of sowingRows) {
  const match = key(alternateNames[name] ?? name)
  const existing = entries.get(match)
  entries.set(match, { name: existing?.name ?? name, category, aliases: [...(existing?.aliases ?? []), name], windows })
}
for (const name of ['Buckwheat', 'Crimson clover', 'Field peas', 'Forage oats', 'Vetch', 'LabLab', 'Phacelia']) {
  if (!entries.has(key(name))) entries.set(key(name), { name, category: 'Cover crops', aliases: [] })
}
const guide = Array.from(entries.values()).sort((a, b) => a.name.localeCompare(b.name))
const categories = Array.from(new Set(guide.map(entry => entry.category))).sort()
const plantingMethods: Record<string, StartMethod> = {
  potato: 'seed-potato', 'sweet potato': 'cutting', garlic: 'bulb', 'asparagus crowns': 'division', 'jerusalem artichoke': 'tuber',
  ginger: 'rhizome', turmeric: 'rhizome', galangal: 'rhizome',
}
const direct = new Set(['carrot', 'parsnip', 'radish', 'turnip', 'beetroot', 'peas', 'broad beans', 'bush beans', 'climbing beans', 'sweet corn'])
const trays = new Set(['tomato', 'capsicum', 'chilli', 'eggplant', 'broccoli', 'cauliflower', 'cabbage', 'celery', 'leek'])
const growingTips: Record<string, { spacing: string; light: string; container: string; harvest: string; companion?: string }> = {
  tomato: { spacing: '45–60 cm', light: 'Full sun', container: 'A large pot with support', harvest: 'Fruit takes on its ripe colour and gives slightly when gently squeezed.', companion: 'Basil can share a sunny bed if both plants have enough room.' },
  cauliflower: { spacing: '45–60 cm', light: 'Full sun', container: 'One plant in a large container', harvest: 'Cut while the head is firm and tightly packed.' },
  carrot: { spacing: '3–8 cm after thinning', light: 'Full sun', container: 'A deep pot with loose soil suits shorter varieties', harvest: 'Check the root shoulder at soil level and lift a sample.' },
  potato: { spacing: '30–40 cm', light: 'Full sun', container: 'A deep grow bag or pot with drainage', harvest: 'Lift a few early potatoes after flowering, or wait for the tops to die back for a main crop.' },
  lettuce: { spacing: '20–30 cm for heads', light: 'Sun or afternoon shade in hot weather', container: 'A wide pot or window box', harvest: 'Take outer leaves as needed, or cut the whole head.' },
  peas: { spacing: '5–10 cm', light: 'Full sun', container: 'A pot with a trellis for climbing varieties', harvest: 'Pick shelling peas when the pods fill out.' },
}
const art: Record<string, number> = { tomato: 0, cauliflower: 1, carrot: 2, potato: 3, lettuce: 4, peas: 5, pumpkin: 6, strawberry: 7, rosemary: 8, calendula: 9, pear: 10 }
export function plantIllustrationTile(name: string) {
  return art[key(name)] ?? 11
}
const monthNames = new Intl.DateTimeFormat('en-AU', { month: 'long' })

function MonthStrip({ label, activeMonths, currentMonth }: { label: string; activeMonths: string[]; currentMonth: string }) {
  return <div className="field-months" aria-label={`${label}: ${activeMonths.join(', ')}`}>
    {months.map((month, index) => <span key={month} data-in-season={activeMonths.includes(month)} title={monthNames.format(new Date(2026, index, 1))}
      aria-label={`${month}, ${activeMonths.includes(month) ? 'in window' : 'outside window'}`} aria-current={month === currentMonth ? 'date' : undefined}>{month}</span>)}
  </div>
}

export function FieldIllustration({ tile }: { tile: number }) {
  return <span className="field-illustration" aria-hidden="true" style={{ backgroundPosition: `${tile % 4 * 100 / 3}% ${Math.floor(tile / 4) * 100 / 3}%` }} />
}

export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function shiftDay(day: string, offset: number) {
  const date = new Date(day + 'T12:00:00')
  date.setDate(date.getDate() + offset)
  return localDay(date)
}

interface Props {
  initialQuery?: string
  garden: GardenData
  onSavePlans: (plans: GardenPlan[]) => void
  onOpenPlant: (id: string) => void
}

export default function SowingGuide({ initialQuery = '', garden, onSavePlans, onOpenPlant }: Props) {
  const [climate, setClimate] = useState(() => {
    const saved = localStorage.getItem('sprig-sowing-climate')
    return climates.find(zone => zone === saved) ?? ''
  })
  const [month, setMonth] = useState(months[new Date().getMonth()])
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState(initialQuery)
  const [onlyNow, setOnlyNow] = useState(false)
  const [limit, setLimit] = useState(18)
  const [chosen, setChosen] = useState(() => initialQuery ? guide.find(entry =>
    [entry.name, ...entry.aliases].some(name => key(name) === key(initialQuery)),
  ) : undefined)
  const [plan, setPlan] = useState<{ name: string; kind: 'sow' | 'plant-out' | 'plant'; storyId?: string }>()
  const planFormRef = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    if (!plan) return
    planFormRef.current?.scrollIntoView({ block: 'center' })
    planFormRef.current?.focus({ preventScroll: true })
  }, [plan])
  const [date, setDate] = useState(localDay())
  const [followUp, setFollowUp] = useState('')
  const [notice, setNotice] = useState('')
  const zoneIndex = climates.findIndex(zone => zone === climate)
  const matches = guide.filter(entry => {
    const searchMatch = [entry.name, ...entry.aliases].some(name => key(name).includes(key(query)))
    return searchMatch && (!category || entry.category === category)
      && (!onlyNow || windowMonths(entry.windows?.[zoneIndex] ?? '').includes(month))
  })
  const chosenKey = key(chosen?.name ?? '')
  const chartDetails = chosen ? seedStarting[chosenKey] ?? chosen.aliases.map(alias => seedStarting[key(alias)]).find(Boolean) : undefined
  const guidance = growingTips[chosenKey]
  const previous = chosen && garden.plantStories.filter(story =>
    [chosen.name, ...chosen.aliases].some(name => key(name) === key(story.plantName) || key(name) === key(`${story.variety ?? ''} ${story.plantName}`)),
  ).sort((a, b) => (b.sownDate || b.plantedDate).localeCompare(a.sownDate || a.plantedDate))[0]
  const harvests = previous ? (garden.harvests ?? []).filter(harvest => harvest.plantStoryIds.includes(previous.id)) : []
  const previousPlace = garden.growingPlaces.find(place => place.id === previous?.currentGrowingPlaceId)
  const seasonalWindow = chosen?.windows?.[zoneIndex] ?? ''
  const sowMonths = windowMonths(seasonalWindow)
  const plantingMethod = plantingMethods[chosenKey]
  const trayOption = chartDetails?.[0].includes('R') ?? trays.has(chosenKey)
  const directOption = chartDetails?.[0].includes('D') ?? direct.has(chosenKey)
  const method = plantingMethod ? 'Plant in place' : trayOption && directOption ? 'Sow directly or start in trays' : trayOption ? 'Start in trays' : directOption ? 'Sow directly' : 'Seasonal window'
  const nurseryTiming = chosen && harvestEstimateEntries.find(([name]) => key(name) === chosenKey)?.[1].nursery
  const plantingOutMonths = new Set<string>()
  if (trayOption && nurseryTiming) {
    const [minDays, maxDays] = nurseryTiming
    for (const name of sowMonths) {
      const index = months.indexOf(name)
      const start = new Date(2026, index, 1 + minDays)
      const end = new Date(2026, index + 1, maxDays)
      for (const date = start; date <= end; date.setMonth(date.getMonth() + 1, 1)) plantingOutMonths.add(months[date.getMonth()])
    }
  }
  const timingMethods: { label: string; method: StartMethod; plantedOut?: boolean }[] = [
    { label: 'From sowing', method: 'seed' }, { label: 'From planting out', method: 'seed', plantedOut: true },
    { label: 'From planting a seedling', method: 'seedling' }, { label: 'From planting a nursery plant', method: 'bought-plant' },
    { label: 'From planting seed potatoes', method: 'seed-potato' }, { label: 'From planting a division', method: 'division' },
    { label: 'From planting a cutting', method: 'cutting' }, { label: 'From planting a bulb', method: 'bulb' },
    { label: 'From planting a rhizome', method: 'rhizome' }, { label: 'From planting a tuber', method: 'tuber' },
  ]
  const timing = chosen ? timingMethods.flatMap(option => {
    const estimate = getHarvestEstimate(chosen.name, '', option.method, Boolean(option.plantedOut))
    return estimate && (!option.plantedOut || estimate.reference === 'planted-out') ? [{ ...option, estimate }] : []
  }).filter((entry, i, all) => all.findIndex(other => other.estimate.reference === entry.estimate.reference && other.estimate.daysMin === entry.estimate.daysMin && other.estimate.daysMax === entry.estimate.daysMax) === i) : []
  const readiness = chosen && getHarvestReadiness(chosen.name, '')
  const begin = (name: string, kind: 'sow' | 'plant-out' | 'plant', storyId?: string) => {
    const today = new Date()
    const monthIndex = months.indexOf(month)
    setDate(monthIndex === today.getMonth() ? localDay(today) : localDay(new Date(today.getFullYear() + Number(monthIndex < today.getMonth()), monthIndex, 1)))
    setFollowUp('')
    setNotice('')
    setPlan({ name, kind, storyId })
  }

  const monthlyPicks = !chosen && !query.trim() && <section className="field-crop">
      <h3>What to plant in {monthNames.format(new Date(2026, months.indexOf(month), 1))}</h3>
      {climate ? <>
        <p>Seasonal picks for {climate.toLowerCase()} gardens</p>
        <div className="field-index">{guide.filter(entry => entry.category === 'Food crops' && windowMonths(entry.windows?.[zoneIndex] ?? '').includes(month))
          .sort((a, b) => Number(key(b.name) in art) - Number(key(a.name) in art)).slice(0, 8).map(entry =>
            <button key={entry.name} type="button" className="field-index-entry" onClick={() => setChosen(entry)}>
              <FieldIllustration tile={art[key(entry.name)] ?? 11} />
              <span><strong>{entry.name}</strong><small>{entry.windows?.[zoneIndex]}</small></span>
            </button>)}</div>
        <button type="button" className="field-button" onClick={() => { setOnlyNow(true); setCategory(''); requestAnimationFrame(() => document.getElementById('sprig-sowing-results')?.scrollIntoView({ block: 'start' })) }}>Browse all in season</button>
      </> : <p>Choose your Australian growing climate to see what to plant each month.</p>}
    </section>

  return <section className="field-guide" aria-label="When to Sow">
    <header className="field-heading"><div><p className="section-label">Plant encyclopedia</p><h2>When to Sow</h2><p>Find a crop, check its growing window, and make a plan.</p></div><FieldIllustration tile={11} /></header>
    <div className="field-controls">
      <label>Find a plant<input type="search" value={query} placeholder="Try cauliflower or pak choi" onChange={event => { setQuery(event.target.value); setLimit(18) }} /></label>
      <label>Australian growing climate<select value={climate} onChange={event => {
        const next = climates.find(zone => zone === event.target.value) ?? ''
        setClimate(next)
        if (next) localStorage.setItem('sprig-sowing-climate', next)
        else { localStorage.removeItem('sprig-sowing-climate'); setOnlyNow(false) }
      }}><option value="">Choose your climate</option>{climates.map(zone => <option key={zone}>{zone}</option>)}</select></label>
      <label>Month<select aria-label="Month" value={month} onChange={event => setMonth(event.target.value)}>{months.map(label => <option key={label}>{label}</option>)}</select></label>
      <label>Plant type<select aria-label="Plant type" value={category} onChange={event => { setCategory(event.target.value); setLimit(18) }}><option value="">All plants</option>{categories.map(label => <option key={label}>{label}</option>)}</select></label>
      <label className="field-check"><input type="checkbox" disabled={!climate} checked={onlyNow} onChange={event => setOnlyNow(event.target.checked)} /> In season this month</label>
    </div>
    {!category && monthlyPicks}
    {chosen && <article className="field-crop" id="sprig-chosen-crop">
      <div className="field-heading">
        <div><p className="section-label">{chosen.category}</p><h3>{chosen.name}</h3></div>
        <FieldIllustration tile={art[chosenKey] ?? (chosen.category === 'Flowers' ? 9 : chosen.category === 'Herbs' ? 8 : 11)} />
        <button type="button" className="field-button" onClick={() => { setChosen(undefined); setPlan(undefined) }}>Close plant</button>
      </div>
      {climate && sowMonths.length > 0 ? <>
        <p><strong>{method}</strong> · {climate} · {seasonalWindow}</p>
        <MonthStrip label={method} activeMonths={sowMonths} currentMonth={month} />
        {plantingOutMonths.size > 0 && <>
          <p><strong>Estimated planting-out window</strong> · From tray sowing plus {nurseryTiming?.join('–')} days to establish seedlings.</p>
          <MonthStrip label="Plant out" activeMonths={months.filter(name => plantingOutMonths.has(name))} currentMonth={month} />
        </>}
        {trayOption && <p>Plant out once seedlings are established and local conditions are suitable.</p>}
      </> : <p>{climate ? 'A regional window is unavailable for this entry. Use your seed packet or local growing advice.' : 'Choose your growing climate to see regional dates.'}</p>}
      {timing.length > 0 && <div><h4>How long it takes</h4>
        <table className="field-timing" aria-label="How long it takes"><thead><tr><th scope="col">Starting point</th><th scope="col">Estimated time</th></tr></thead><tbody>{timing.map(({ label, estimate }) => {
          const scale = estimate.unit === 'months' ? 30.44 : 1
          const min = Math.round(estimate.daysMin / scale)
          const max = Math.round(estimate.daysMax / scale)
          return <tr key={label}><th scope="row">{label}</th><td><strong>{min}{min !== max && `–${max}`} {estimate.unit === 'months' ? 'months' : 'days'}</strong><small>{estimate.mode === 'production-start' ? 'To first picking or production' : 'To harvest maturity'}</small></td></tr>
        })}</tbody></table></div>}
      {(guidance || chartDetails) && <div><h4>How to grow it</h4>
        {chartDetails && <p>{chartDetails[1]} cm between plants{chartDetails[2] && ` · Germinates in about ${chartDetails[2]} days`}{chartDetails[3] && ` · Flowers in about ${chartDetails[3]} days`} </p>}
        {guidance && <><p>{!chartDetails && `${guidance.spacing} between plants · `}{guidance.light} · {guidance.container}</p><p>{guidance.harvest}</p>{guidance.companion && <details><summary>Companion planting</summary><p>{guidance.companion}</p></details>}</>}
      </div>}
      {readiness && <p>{readiness.text} </p>}
      {previous && <div className="field-history"><h4>Last time in your garden</h4>
        <button type="button" className="field-button" onClick={() => onOpenPlant(previous.id)}>{previous.displayName || previous.plantName}</button>
        <p>{previous.sownDate ? `Sown ${previous.sownDate}` : previous.plantedDate ? `Started ${previous.plantedDate}` : 'Start date unknown'}{previousPlace && ` · ${previousPlace.name}`}</p>
        <p>{harvests.length ? `${harvests.length} harvest record${harvests.length === 1 ? '' : 's'}. ${harvests.slice().sort((a, b) => b.date.localeCompare(a.date))[0].notes ?? ''}` : 'No harvest recorded yet.'}</p>
        <button type="button" className="field-button" onClick={() => begin(chosen.name, previous.startMethod === 'seed' ? 'sow' : 'plant', previous.id)}>Plan again</button>
      </div>}
      <details className="field-source"><summary>Sources and growing notes</summary><ul>{[...new Map([
        ...timing.map(({ estimate }) => [estimate.source.url, estimate.source.label] as const),
        ...(chartDetails ? [[seedStartingSource, 'Seed starting guide']] as const : []),
        ...(readiness ? [[readiness.url, 'Harvest guidance']] as const : []),
      ]).entries()].map(([url, label]) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>)}
      <li><a href={sowingSource} target="_blank" rel="noreferrer">Australian sowing chart</a></li></ul></details>
      <div className="field-actions"><button type="button" className="field-button" onClick={() => begin(chosen.name, method === 'Plant in place' ? 'plant' : 'sow')}>{method === 'Plant in place' ? 'Plan planting' : 'Plan a sowing'}</button>
      {trayOption && <button type="button" className="field-button" onClick={() => begin(chosen.name, 'plant-out')}>Plan planting out</button>}</div>
    </article>}
    {plan && <form ref={planFormRef} tabIndex={-1} aria-labelledby="field-sowing-plan-title" className="field-crop" onSubmit={event => {
      event.preventDefault()
      const gap = Number(followUp)
      const story = garden.plantStories.find(item => item.id === plan.storyId)
      const timestamp = new Date().toISOString()
      const create = (day: string, title: string): GardenPlan => ({
        id: crypto.randomUUID(), date: day, title, kind: plan.kind, status: 'planned', createdAt: timestamp,
        referencePlantStoryId: plan.storyId,
        plannedPlant: { plantName: story?.plantName || plan.name, variety: story?.variety,
          startMethod: story?.startMethod ?? (plan.kind === 'plant' ? plantingMethod : plan.kind === 'sow' ? 'seed' : undefined) },
      })
      const title = `${plan.kind === 'sow' ? 'Sow' : plan.kind === 'plant-out' ? 'Plant out' : 'Plant'} ${plan.name}`
      const batch = [create(date, title)]
      if (plan.kind === 'sow' && gap > 0) batch.push(create(shiftDay(date, gap), `Sow another batch of ${plan.name}`))
      onSavePlans(batch)
      setPlan(undefined)
      setNotice(batch.length === 1 ? 'Plan added to Calendar.' : 'Both sowings were added to Calendar.')
    }}>
      <h3 id="field-sowing-plan-title">Plan {plan.name}</h3>
      <div className="field-controls"><label>Date<input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label>
      {plan.kind === 'sow' && <label>Second sowing in days (optional)<input type="number" min="1" max="365" value={followUp} onChange={event => setFollowUp(event.target.value)} /></label>}</div>
      <div className="field-actions"><button className="field-button" type="submit">Save to Calendar</button><button className="field-button" type="button" onClick={() => setPlan(undefined)}>Cancel</button></div>
    </form>}
    {notice && <p role="status">{notice}</p>}
    <p className="field-results" id="sprig-sowing-results">{matches.length} {matches.length === 1 ? 'plant' : 'plants'}</p>
    <div className="field-index">{matches.slice(0, limit).map(entry => {
      const name = key(entry.name)
      const inSeason = windowMonths(entry.windows?.[zoneIndex] ?? '').includes(month)
      return <button type="button" key={entry.name} className="field-index-entry" aria-pressed={chosen?.name === entry.name} onClick={() => {
        setChosen(entry); setPlan(undefined); setNotice('')
        requestAnimationFrame(() => document.getElementById('sprig-chosen-crop')?.scrollIntoView({ block: 'start' }))
      }}>
        <FieldIllustration tile={art[name] ?? (entry.category === 'Flowers' ? 9 : entry.category === 'Herbs' ? 8 : 11)} />
      <span><strong>{entry.name}</strong><small>{inSeason ? 'In season' : entry.category}</small></span>
      </button>
    })}</div>
    {limit < matches.length && <button type="button" className="field-button" onClick={() => setLimit(limit + 36)}>Show more plants</button>}
    {query.trim() && !matches.length && <p>{guide.some(entry => [entry.name, ...entry.aliases].some(name => key(name).includes(key(query))))
      ? 'No results match these filters.' : <>Sprig has no entry for this name yet. <button type="button" className="field-button" onClick={() => begin(query.trim(), 'sow')}>Plan a sowing for {query.trim()}</button></>}</p>}
    {category && monthlyPicks}
  </section>
}
