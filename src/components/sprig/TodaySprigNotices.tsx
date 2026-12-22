import { useId, useState } from 'react'
import type { GardenData, PlantStory } from '../../types'
import {
  getSprigInsightStrengthDescription, getSprigInsightStrengthLabel,
  type SprigInsight, type SprigInsightAction, type SprigInsightEvidence,
} from '../../utils/sprigInsights'
import { InsightArchive, InsightControls, type getSprigInsightHistory } from './SprigInsightHistory'
import poses from '../../images/sprig/sprig-moment-poses.webp'

const INSIGHT_VISIBILITY_KEY = 'gom-today-insights-hidden-v1'

type History = ReturnType<typeof getSprigInsightHistory>
interface Props {
  garden: GardenData
  insights: SprigInsight[]
  history: History
  onAction: (action: SprigInsightAction) => void
  canOpenEvidence: (evidence: SprigInsightEvidence) => boolean
  onEvidence: (evidence: SprigInsightEvidence) => void
}

function harvestKind(insight: SprigInsight) {
  if (insight.id.startsWith('harvest-window-late-')) return 'late'
  if (insight.id.startsWith('harvest-window-now-')) return 'window'
  if (insight.id.startsWith('later-than-history-')) return 'history'
  return null
}

function plantKey(value?: string) {
  return (value ?? '').trim().toLocaleLowerCase().replace(/\s+/gu, ' ')
}

/** Group cards asking the same timing question about the same crop/variety.
 * Differences in dates or numbers stay attached to the individual stories. */
function groupTodayInsights(garden: GardenData, insights: SprigInsight[]): SprigInsight[][] {
  const groups: SprigInsight[][] = []
  const byMeaning = new Map<string, SprigInsight[]>()
  for (const insight of insights) {
    const kind = harvestKind(insight)
    const story = insight.plantStoryIds?.length === 1 ? insight.plantStoryIds[0] : undefined
    const plant = singleStory(garden, insight)
    if (!kind || !story || !plant || !plantKey(plant.plantName) || insight.evidence.length !== 1 ||
        insight.evidence[0].recordType !== 'plant-story' ||
        insight.evidence[0].recordId !== story ||
        insight.actions?.some(a => a.type === 'open-plant' && a.plantStoryId !== story)) {
      groups.push([insight])
      continue
    }
    const evidence = insight.evidence[0]
    const key = JSON.stringify([kind, plantKey(plant.plantName), plantKey(plant.variety),
      plantKey(evidence.label), insight.family, insight.title,
      insight.actions?.map(a => [a.type, a.label, a.gardenTrialId, a.plantStoryIds])])
    const existing = byMeaning.get(key)
    if (existing && !existing.some(item => item.plantStoryIds?.[0] === story)) existing.push(insight)
    else {
      const group = [insight]
      if (!existing) byMeaning.set(key, group)
      groups.push(group)
    }
  }
  return groups
}

function dateLabel(raw?: string): string | undefined {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined
  const date = new Date(raw + 'T12:00:00')
  return Number.isNaN(date.getTime()) ? undefined : new Intl.DateTimeFormat(undefined,
    { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function singleStory(garden: GardenData, insight: SprigInsight): PlantStory | undefined {
  return insight.plantStoryIds?.length === 1
    ? garden.plantStories.find(story => story.id === insight.plantStoryIds?.[0])
    : undefined
}

function storyContext(garden: GardenData, insight: SprigInsight): string | undefined {
  const story = singleStory(garden, insight)
  if (!story) return undefined
  const place = garden.growingPlaces.find(place => place.id === story.currentGrowingPlaceId)?.name
  const date = dateLabel(story.sownDate) ?? dateLabel(story.plantedDate)
  return [place, date && (dateLabel(story.sownDate) ? 'Sown ' : 'Planted ') + date].filter(Boolean).join(' · ') || undefined
}

/** Use only the explicit dates, timings and comparisons supplied by the existing insight. */
function glance(insight: SprigInsight): { title: string; message?: string; facts: string[]; condensed?: boolean } {
  const kind = harvestKind(insight)
  const evidence = insight.evidence[0]
  const label = evidence?.label
  const fact = evidence?.detail
  if (kind === 'late' && label) return {
    title: label + ': harvest check-in',
    facts: fact ? [fact] : [],
    message: 'No harvest recorded yet.',
    condensed: true,
  }
  if (kind === 'window' && label) return {
    title: label + ': expected harvest window',
    facts: fact ? [fact] : [],
    condensed: true,
  }
  if (kind === 'history' && label) {
    const earlier = /had reached first harvest by ([^.]+)\./u.exec(insight.message)?.[1]
    return {
      title: label + ': no harvest logged yet',
      facts: [...(earlier ? ['Earlier first harvests: up to ' + earlier] : []), ...(fact ? [fact] : [])],
      condensed: true,
    }
  }
  if (insight.id.startsWith('harvest-baseline-')) {
    const range = /^Across (\d+) recorded stories, first harvest has ranged from ([^.]+) to ([^.]+)\. The middle of those records is around ([^.]+)\.$/u.exec(insight.message)
    const equal = /^Across (\d+) recorded stories, first harvest occurred at ([^.]+)\.$/u.exec(insight.message)
    const crop = /^(.+) is building its own history in Sprig$/u.exec(insight.title)?.[1]
    if (crop && range) return {
      title: crop + ': earlier harvest timing',
      facts: [range[1] + ' recorded stories', 'First harvest: ' + range[2] + ' to ' + range[3], 'Middle: about ' + range[4]],
      condensed: true,
    }
    if (crop && equal) return {
      title: crop + ': earlier harvest timing',
      facts: [equal[1] + ' recorded stories', 'First harvest: ' + equal[2]],
      condensed: true,
    }
  }
  return { title: insight.title, message: insight.message, facts: [] }
}

function NoticeFacts({ facts }: { facts: string[] }) {
  return facts.length ? <div className="today-insight-facts plant-smart-comparison-reasons">
    {facts.map((fact, index) => <span className="today-insight-fact" key={index}>{fact}</span>)}
  </div> : null
}

function actionList(insight: SprigInsight) {
  return (insight.actions ?? []).filter(action => action.type !== 'none')
}

function InsightActionButton({ action, onAction, primary }: {
  action: SprigInsightAction; onAction: Props['onAction']; primary?: boolean;
}) {
  return <button className={'secondary-button plant-smart-comparison-button' + (primary ? ' today-insight-primary' : '')}
    type="button" onClick={() => onAction(action)}>{action.label}</button>
}

function InsightDetails({ insight, history, onAction, onEvidence, canOpenEvidence }: {
  insight: SprigInsight; history: History; onAction: Props['onAction']; onEvidence: Props['onEvidence'];
  canOpenEvidence: Props['canOpenEvidence'];
}) {
  const actions = actionList(insight).slice(1)
  return <div className="sprig-why-content">
    {glance(insight).condensed && <p>{insight.message}</p>}
    <p>{insight.reasoning}</p>
    <p className="sprig-strength-explanation"><strong>{getSprigInsightStrengthLabel(insight.strength)}:</strong>{' '}
      {getSprigInsightStrengthDescription(insight.strength)}</p>
    {insight.evidence.length > 0 && <div className="sprig-evidence-list">
      <p className="sprig-evidence-heading">Evidence Sprig used</p>
      {insight.evidence.map((evidence, index) => {
        const key = evidence.recordType + '-' + evidence.recordId + '-' + index
        const content = <span><strong>{evidence.label}</strong>{evidence.detail && <small>{evidence.detail}</small>}</span>
        return canOpenEvidence(evidence) ? <button key={key} type="button" className="sprig-evidence-item sprig-evidence-button"
          onClick={() => onEvidence(evidence)}>{content}<span aria-hidden="true">›</span></button>
          : <div className="sprig-evidence-item" key={key}>{content}</div>
      })}
    </div>}
    <p className="sprig-caution-note">Sprig describes what the records show. A relationship between records does not, by itself, prove what caused it.</p>
    {actions.length > 0 && <div className="sprig-notice-actions">
      {actions.map((action, index) => <InsightActionButton key={action.type + index} action={action} onAction={onAction} />)}
    </div>}
    <div className="sprig-notice-management"><InsightControls insight={insight} history={history} /></div>
  </div>
}

function insightStatus(history: History, insight: SprigInsight) {
  const status = history.entries[insight.id]?.status
  if (status === 'put-aside' && history.newEvidence(insight).length) return 'New evidence'
  return status === 'acknowledged' ? 'Acknowledged' : 'New'
}

function isHappyHarvestMilestone(garden: GardenData, insight: SprigInsight): boolean {
  if (insight.family !== 'milestone') return false
  const story = singleStory(garden, insight) ??
    (insight.id.startsWith('first-harvest-baseline-') ? garden.plantStories.find(candidate => {
      const cropKey = [plantKey(candidate.plantName), plantKey(candidate.variety)].filter(Boolean).join('::')
      return insight.subjectKey === 'baseline:' + cropKey
    }) : undefined)
  if (!story || story.status === 'failed') return false
  const harvests = garden.harvests.filter(harvest => harvest.plantStoryIds.includes(story.id))
  return !harvests.some(harvest => harvest.quality === 'poor') &&
    harvests.some(harvest => harvest.quality === 'good' || harvest.quality === 'excellent' ||
      (harvest.count ?? 0) > 0 || (harvest.measurementAmount ?? 0) > 0)
}

export default function TodaySprigNotices({ garden, insights, history, onAction, canOpenEvidence, onEvidence }: Props) {
  const groups = groupTodayInsights(garden, insights)
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(INSIGHT_VISIBILITY_KEY) === '1' } catch { return false }
  })
  const celebrate = insights.length > 0 && insights.every(insight => isHappyHarvestMilestone(garden, insight))
  const poseClipId = useId()
  const pose = celebrate ? [528, 95, 462, 840] : [1025, 125, 511, 810]
  return <section className="sprig-notices-section today-insight-section" aria-label="Sprig insights">
    <details className="plant-smart-comparisons today-insight-panel" open={!hidden} onToggle={event => {
      const nextHidden = !event.currentTarget.open
      if (nextHidden === hidden) return
      setHidden(nextHidden)
      try { localStorage.setItem(INSIGHT_VISIBILITY_KEY, nextHidden ? '1' : '0') } catch { /* Visit-only preference. */ }
    }}>
      <summary className="plant-smart-comparison-summary today-insight-heading">
        <span className="plant-smart-comparison-summary-copy">
          <span className="section-label">Sprig noticed</span>
          <strong role="heading" aria-level={2}>{groups.length} {groups.length === 1 ? 'insight' : 'insights'}</strong>
        </span>
        <svg className={'today-insight-sprig' + (celebrate ? ' is-celebrating' : '')}
          viewBox={pose.join(' ')} aria-hidden="true" focusable="false">
          <defs><clipPath id={poseClipId}><rect x={pose[0]} y={pose[1]} width={pose[2]} height={pose[3]} /></clipPath></defs>
          <image href={poses} width="1536" height="1024" clipPath={`url(#${poseClipId})`} />
        </svg>
        <span className="plant-smart-comparison-summary-action">
          <span className="plant-smart-comparison-open-label">Show</span>
          <span className="plant-smart-comparison-close-label">Hide</span>
          <span className="plant-smart-comparison-chevron" aria-hidden="true">›</span>
        </span>
      </summary>
      <div className="plant-smart-comparison-content today-insight-content">
    {groups.length ? <div className="sprig-notice-list plant-smart-comparison-list">
      {groups.map(group => {
        const insight = group[0]
        const summary = glance(insight)
        const primary = actionList(insight)[0]
        const context = storyContext(garden, insight)
        const isGroup = group.length > 1
        return <article key={insight.id} className={'sprig-notice-card plant-smart-comparison sprig-notice-' + insight.family}>
          <header className="today-insight-card-heading">
            <span className="plant-smart-comparison-crop">{isGroup ? group.length + ' Plant Stories' : insightStatus(history, insight)}</span>
            <h3>{summary.title}</h3>
          </header>
          {!isGroup && context && <p className="today-insight-context">{context}</p>}
          {!isGroup && <NoticeFacts facts={summary.facts} />}
          {!isGroup && summary.message && <p className="sprig-notice-message">{summary.message}</p>}
          {isGroup ? <details className="sprig-why today-insight-group">
            <summary>See each Plant Story</summary>
            <div className="today-insight-group-items">
              {group.map((item, index) => {
                const actual = storyContext(garden, item)
                const action = actionList(item)[0]
                return <div key={item.id} className="today-insight-record">
                  <p><strong>Story {index + 1}</strong>{actual && <span>{actual}</span>}</p>
                  <NoticeFacts facts={glance(item).facts} />
                  {action && <div className="sprig-notice-actions" aria-label={'Action for story ' + (index + 1)}>
                    <InsightActionButton action={action} onAction={onAction} primary />
                  </div>}
                  <details className="sprig-why">
                    <summary>Why I noticed · more actions</summary>
                    <InsightDetails insight={item} history={history} onAction={onAction} onEvidence={onEvidence}
                      canOpenEvidence={canOpenEvidence} />
                  </details>
                </div>
              })}
            </div>
          </details> : <>
            {primary && <div className="sprig-notice-actions"><InsightActionButton action={primary} onAction={onAction} primary /></div>}
            <details className="sprig-why">
              <summary>Why I noticed · more actions</summary>
              <InsightDetails insight={insight} history={history} onAction={onAction} onEvidence={onEvidence} canOpenEvidence={canOpenEvidence} />
            </details>
          </>}
        </article>
      })}
    </div> : <p className="today-insight-quiet">Nothing that needs your attention here today. I’ll keep an eye on what your garden records show.</p>}
        <InsightArchive history={history} />
      </div>
    </details>
  </section>
}
