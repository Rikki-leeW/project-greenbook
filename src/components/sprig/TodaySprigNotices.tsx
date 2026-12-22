import { useId } from 'react'
import type { GardenData, PlantStory } from '../../types'
import {
  getSprigInsightStrengthDescription, getSprigInsightStrengthLabel,
  type SprigInsight, type SprigInsightAction, type SprigInsightEvidence,
} from '../../utils/sprigInsights'
import { InsightArchive, InsightControls, type getSprigInsightHistory } from './SprigInsightHistory'
import poses from '../../images/sprig/sprig-moment-poses.webp'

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

/** Group only genuinely equivalent single-story timing observations. Exact
 * factual text and action shapes must agree; IDs stay isolated for history. */
function groupTodayInsights(insights: SprigInsight[]): SprigInsight[][] {
  const groups: SprigInsight[][] = []
  const byMeaning = new Map<string, SprigInsight[]>()
  for (const insight of insights) {
    const kind = harvestKind(insight)
    const story = insight.plantStoryIds?.length === 1 ? insight.plantStoryIds[0] : undefined
    if (!kind || !story || insight.evidence.length !== 1 ||
        insight.evidence[0].recordType !== 'plant-story' ||
        insight.evidence[0].recordId !== story ||
        insight.actions?.some(a => a.type === 'open-plant' && a.plantStoryId !== story)) {
      groups.push([insight])
      continue
    }
    const evidence = insight.evidence[0]
    const key = JSON.stringify([kind, insight.family, insight.strength, insight.title, insight.message,
      insight.reasoning, insight.relevantDate, evidence.label, evidence.detail,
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

/** Short presentation only: timing facts come from the specific existing record. */
function glance(insight: SprigInsight) {
  const kind = harvestKind(insight)
  const evidence = insight.evidence[0]
  if (!kind || !evidence?.label) return { title: insight.title, message: insight.message, fact: undefined }
  if (kind === 'late') return {
    title: evidence.label + ': worth a harvest check?',
    fact: evidence.detail,
    message: 'No harvest recorded yet. That doesn’t mean anything is wrong.',
  }
  if (kind === 'window') return {
    title: evidence.label + ': expected harvest window',
    fact: evidence.detail,
    message: 'This is the first-harvest timing saved for this story.',
  }
  return {
    title: evidence.label + ': later than earlier harvests',
    fact: evidence.detail,
    earlier: /had reached first harvest by ([^.]+)\./u.exec(insight.message)?.[1],
    message: 'The comparison is about timing, not what caused it.',
  }
}

function actionList(insight: SprigInsight) {
  return (insight.actions ?? []).filter(action => action.type !== 'none')
}

function InsightActionButton({ action, onAction, primary }: {
  action: SprigInsightAction; onAction: Props['onAction']; primary?: boolean;
}) {
  return <button className={primary ? 'sprig-notice-primary-action' : 'sprig-notice-secondary-action'}
    type="button" onClick={() => onAction(action)}>{action.label}</button>
}

function InsightDetails({ insight, history, onAction, onEvidence, canOpenEvidence }: {
  insight: SprigInsight; history: History; onAction: Props['onAction']; onEvidence: Props['onEvidence'];
  canOpenEvidence: Props['canOpenEvidence'];
}) {
  const actions = actionList(insight).slice(1)
  return <div className="sprig-why-content">
    {harvestKind(insight) && <p>{insight.message}</p>}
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
  const cleanKey = (value?: string) => (value ?? '').trim().toLocaleLowerCase().replace(/\s+/gu, ' ')
  const story = singleStory(garden, insight) ??
    (insight.id.startsWith('first-harvest-baseline-') ? garden.plantStories.find(candidate => {
      const cropKey = [cleanKey(candidate.plantName), cleanKey(candidate.variety)].filter(Boolean).join('::')
      return insight.subjectKey === 'baseline:' + cropKey
    }) : undefined)
  if (!story || story.status === 'failed') return false
  const harvests = garden.harvests.filter(harvest => harvest.plantStoryIds.includes(story.id))
  return !harvests.some(harvest => harvest.quality === 'poor') &&
    harvests.some(harvest => harvest.quality === 'good' || harvest.quality === 'excellent' ||
      (harvest.count ?? 0) > 0 || (harvest.measurementAmount ?? 0) > 0)
}

export default function TodaySprigNotices({ garden, insights, history, onAction, canOpenEvidence, onEvidence }: Props) {
  const groups = groupTodayInsights(insights)
  const celebrate = insights.length > 0 && insights.every(insight => isHappyHarvestMilestone(garden, insight))
  const poseClipId = useId()
  const pose = celebrate ? [528, 95, 462, 840] : [1025, 125, 511, 810]
  return <section className="sprig-notices-section today-insight-section" aria-labelledby="sprig-notices-title">
    <header className="today-insight-heading">
      <p className="sprig-today-kicker">From Sprig</p>
      <h2 id="sprig-notices-title">{celebrate ? 'Look what grew!' : 'What I’ve noticed'}</h2>
      <svg className={'today-insight-sprig' + (celebrate ? ' is-celebrating' : '')}
        viewBox={pose.join(' ')} aria-hidden="true" focusable="false">
        <defs><clipPath id={poseClipId}><rect x={pose[0]} y={pose[1]} width={pose[2]} height={pose[3]} /></clipPath></defs>
        <image href={poses} width="1536" height="1024" clipPath={`url(#${poseClipId})`} />
      </svg>
    </header>
    {groups.length ? <div className="sprig-notice-list">
      {groups.map(group => {
        const insight = group[0]
        const summary = glance(insight)
        const primary = actionList(insight)[0]
        const context = storyContext(garden, insight)
        const isGroup = group.length > 1
        return <article key={insight.id} className={'sprig-notice-card sprig-notice-' + insight.family}>
          <div className="sprig-notice-topline">
            <p className="sprig-notice-eyebrow">{insight.eyebrow}</p>
            <span className="sprig-strength-pill">{isGroup ? group.length + ' Plant Stories' : insightStatus(history, insight)}</span>
          </div>
          <h3>{summary.title}</h3>
          {!isGroup && context && <p className="today-insight-context">{context}</p>}
          {(summary.fact || summary.earlier) && <div className="today-insight-facts">
            {summary.earlier && <p className="today-insight-fact">Earlier first harvests took up to {summary.earlier}</p>}
            {summary.fact && <p className="today-insight-fact">{summary.fact}</p>}
          </div>}
          <p className="sprig-notice-message">{summary.message}</p>
          {isGroup ? <details className="sprig-why today-insight-group">
            <summary>See {group.length} Plant Stories</summary>
            <div className="today-insight-group-items">
              {group.map((item, index) => {
                const actual = storyContext(garden, item)
                const action = actionList(item)[0]
                return <div key={item.id} className="today-insight-record">
                  <p><strong>Story {index + 1}</strong>{actual && <span>{actual}</span>}</p>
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
  </section>
}
