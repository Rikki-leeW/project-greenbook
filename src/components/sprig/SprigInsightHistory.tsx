import type { GardenData } from '../../types'
import type { SprigInsight } from '../../utils/sprigInsights'

const storageKey = 'gom-sprig-insight-history'
type Entries = NonNullable<GardenData['sprigInsightHistory']>
type Entry = Entries[string]

function readHistory(): Record<string, Entry> {
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? '{}') ?? {}
  } catch {
    return {}
  }
}

export function getSprigInsightHistory(
  savedEntries: GardenData['sprigInsightHistory'],
  setEntries: (history: Entries) => void,
) {
  const entries = savedEntries ?? readHistory()

  function newEvidence(insight: SprigInsight) {
    const previous = entries[insight.id]?.insight
    if (!previous || (previous.strength === insight.strength && previous.reasoning === insight.reasoning)) return []
    return insight.evidence.filter(item => !previous.evidence.some(old =>
      old.recordType === item.recordType && old.recordId === item.recordId))
  }

  function setStatus(insight: SprigInsight, status: Entry['status']) {
    const next = { ...entries, [insight.id]: { insight, status } }
    setEntries(next)
  }

  return {
    entries,
    setStatus,
    newEvidence,
    isVisible: (insight: SprigInsight) => entries[insight.id]?.status !== 'put-aside' || newEvidence(insight).length > 0,
  }
}

type History = ReturnType<typeof getSprigInsightHistory>

export function InsightControls({ insight, history }: { insight: SprigInsight; history: History }) {
  const entry = history.entries[insight.id]
  const evidence = history.newEvidence(insight)
  const resurfaced = entry?.status === 'put-aside' && evidence.length > 0
  return <div>
    <p>{entry?.status === 'acknowledged' ? 'Acknowledged' : 'New'}</p>
    {resurfaced && <p>New evidence since you put this aside: {evidence.map(item => item.label).join(', ')}.</p>}
    {entry?.status !== 'acknowledged' && <button type="button" className="text-button"
      onClick={() => history.setStatus(insight, 'acknowledged')}>Acknowledge</button>}
    <button type="button" className="text-button"
      onClick={() => history.setStatus(insight, 'put-aside')}>Put aside</button>
  </div>
}

export function InsightArchive({ history }: { history: History }) {
  const archived = Object.values(history.entries).filter(entry => entry.status === 'put-aside')
  return <details className="sprig-insight-archive">
    <summary className="secondary-button">Insights put aside ({archived.length})</summary>
    {archived.length === 0 && <p>Insights you put aside will appear here.</p>}
    {archived.map(({ insight }) => <article key={insight.id}>
      <h3>{insight.title}</h3>
      <p>{insight.message}</p>
      <button type="button" className="text-button"
        onClick={() => history.setStatus(insight, 'acknowledged')}>Restore insight</button>
    </article>)}
  </details>
}
