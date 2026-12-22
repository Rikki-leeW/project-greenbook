import sprigScene from '../images/sprig/sprig-standing.png'
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'

import FunctionPageTemplate from '../components/templates/FunctionPageTemplate'
import SprigGardenHelp from '../components/sprig/SprigGardenHelp'
import SprigJournalMatches from '../components/sprig/SprigJournalMatches'
import type { GardenData } from '../types'
import type { AppPage } from '../types/navigation'
import { getCanonicalCropKey } from '../utils/cropNames'
import { findSprigJournalCandidates } from '../utils/sprigJournalMatches'
import { readSprigTrialLink } from '../utils/sprigTrialAi'
import {
  buildSprigInsights,
  getSprigInsightFamilyLabel,
  getSprigInsightStrengthDescription,
  getSprigInsightStrengthLabel,
  getSprigSmartInsights,
  type SprigInsight,
  type SprigInsightAction,
} from '../utils/sprigInsights'

interface AskSprigProps {
  initialHelpQuestion?: string
  onSaveToJournal: (notes: string) => void
  gardenData: GardenData
  onNavigate: (page: AppPage) => void
  onBack?: () => void
  journeyBackLabel?: string | null
  onOpenPlant?: (plantStoryId: string) => void
  onComparePlants?: (plantStoryIds: string[]) => void
  onOpenTrial?: (gardenTrialId: string) => void
  onOpenEvent: (eventId: string) => void
  onOpenWeatherReading: (readingId: string) => void
}

const SUGGESTED_QUESTIONS = [
  'What should I pay attention to this week?',
  'What has worked well in my garden?',
  'Have my potatoes wilted like this before?',
  'Is anything unusual or worth watching?',
]

const STOP_WORDS = new Set([
  'about', 'anything', 'does', 'garden', 'have', 'from', 'know', 'look',
  'please', 'should', 'show', 'sprig', 'tell', 'that', 'this', 'what',
  'when', 'where', 'which', 'with', 'your',
])

const INTENT_WORDS = new Set([
  'all', 'again', 'attention', 'best', 'better', 'before', 'doing', 'ever',
  'experiment', 'happened', 'harvest', 'harvests', 'history', 'last', 'look',
  'now', 'pay', 'perform', 'photo', 'photos', 'photograph', 'photographs',
  'picture', 'pictures', 'previous', 'remember', 'see', 'successful',
  'time', 'today', 'trial', 'trials', 'unusual', 'watch', 'watching',
  'week', 'well', 'will', 'work', 'worked', 'worth', 'wrong', 'changing',
])

function wordsIn(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
}

function searchableInsight(insight: SprigInsight): string {
  return [
    insight.title,
    insight.message,
    insight.reasoning,
    insight.subjectKey,
    ...insight.evidence.flatMap(item => [item.label, item.detail]),
  ].filter(Boolean).join(' ').toLowerCase()
}

function chooseAnswer(
  question: string,
  insights: SprigInsight[],
  gardenData: GardenData,
): SprigInsight[] {
  const clean = question.trim().toLowerCase()
  if (!clean) return []

  let preferredFamilies: SprigInsight['family'][] = []

  if (/watch|attention|now|week|today|unusual|wrong|changing/.test(clean)) {
    preferredFamilies = ['happening-now', 'worth-watching', 'comparison']
  } else if (/work|best|better|perform|harvest|successful|again/.test(clean)) {
    preferredFamilies = ['from-your-garden', 'comparison', 'garden-maths', 'trial']
  } else if (/last time|before|previous|history|remember/.test(clean)) {
    preferredFamilies = ['from-your-garden', 'photographs', 'trial', 'milestone']
  } else if (/photo|look|see|picture/.test(clean)) {
    preferredFamilies = ['photographs']
  } else if (/trial|experiment/.test(clean)) {
    preferredFamilies = ['trial']
  }

  const words = wordsIn(clean).filter(word => word.length > 2 && !STOP_WORDS.has(word) && !INTENT_WORDS.has(word))
  const questionWords = new Set(words.map(getCanonicalCropKey))

  const relevantPlantIds = new Set(
    gardenData.plantStories
      .filter(story => {
        const plantWords = wordsIn([
          story.displayName,
          story.plantName,
          story.variety,
        ].filter(Boolean).join(' '))

        return plantWords.some(word => questionWords.has(getCanonicalCropKey(word)))
      })
      .map(story => story.id),
  )

  return insights
    .map(insight => {
      const haystack = new Set(wordsIn(searchableInsight(insight)).map(getCanonicalCropKey))
      const wordScore = words.reduce(
        (score, word) => score + (haystack.has(getCanonicalCropKey(word)) ? 3 : 0),
        0,
      )
      const familyScore = preferredFamilies.includes(insight.family) ? 5 : 0
      const subjectScore = relevantPlantIds.size > 0 && (
        insight.plantStoryIds?.some(id => relevantPlantIds.has(id)) ||
        insight.evidence.some(item =>
          item.recordType === 'plant-story' && relevantPlantIds.has(item.recordId),
        )
      ) ? 8 : 0
      const matchScore = wordScore + familyScore + subjectScore
      const isRelevant = relevantPlantIds.size > 0 ? subjectScore > 0
        : words.length > 0 ? wordScore > 0 : familyScore > 0
      return { insight, isRelevant, score: matchScore * 100 + insight.priority }
    })
    .filter(item => item.isRelevant)
    .sort((first, second) => second.score - first.score)
    .slice(0, 4)
    .map(item => item.insight)
}

function runAction(action: SprigInsightAction, props: AskSprigProps) {
  switch (action.type) {
    case 'open-plant':
      if (action.plantStoryId) props.onOpenPlant?.(action.plantStoryId)
      return
    case 'compare-plants':
      if (action.plantStoryIds && action.plantStoryIds.length > 1) {
        props.onComparePlants?.(action.plantStoryIds)
      }
      return
    case 'open-trial':
      if (action.gardenTrialId) props.onOpenTrial?.(action.gardenTrialId)
      return
    case 'open-gallery': props.onNavigate('garden-gallery'); return
    case 'open-calendar': props.onNavigate('calendar'); return
    case 'open-harvests': props.onNavigate('harvest'); return
    case 'open-journal': props.onNavigate('journal'); return
    default: return
  }
}

export default function AskSprig(props: AskSprigProps) {
  const [mode, setMode] = useState<'records' | 'guidance'>(() => props.initialHelpQuestion || readSprigTrialLink() ? 'guidance' : 'records')
  const [question, setQuestion] = useState('')
  const [askedQuestion, setAskedQuestion] = useState('')
  const [helpQuestion, setHelpQuestion] = useState(props.initialHelpQuestion ?? '')
  const result = useMemo(() => buildSprigInsights(props.gardenData), [props.gardenData])
  const answers = useMemo(
    () => chooseAnswer(askedQuestion, result.insights, props.gardenData),
    [askedQuestion, result.insights, props.gardenData],
  )
  const journalMatches = useMemo(() => findSprigJournalCandidates(askedQuestion, props.gardenData), [askedQuestion, props.gardenData])

  function openGuidance(value = '') {
    setHelpQuestion(value)
    setMode('guidance')
  }

  function ask(value: string) {
    const next = value.trim()
    if (!next) return
    setQuestion(next)
    setAskedQuestion(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (/\b(?:how (?:often|much) (?:.{0,28})\bwater\w*|when (?:.{0,18})\bwater\w*|what (?:pest|disease)\b|identify (?:this|a|the) (?:pest|bug|disease|insect)|what is (?:chewing|eating|wrong with))\b/i.test(question) &&
      !/\b(?:before|last|logged|recorded|did i|already)\b/i.test(question)) {
      openGuidance(question.trim())
      return
    }
    ask(question)
  }

  const startingObservations = getSprigSmartInsights(result, 3)

  return (
    <FunctionPageTemplate
      activePage="ask-sprig"
      onNavigate={props.onNavigate}
      pageId="ask-sprig-top"
      className="garden-category-page sprig-smart-page ask-sprig-page"
      journeyBackLabel={props.journeyBackLabel ?? 'Back'}
      onJourneyBack={props.onBack}
      homeLabel="Garden Gate"
      onHome={() => props.onNavigate('gate')}
      navigationAriaLabel="Ask Sprig navigation"
      eyebrow="The Garden Keeper"
      title="Ask Sprig"
    >
      <div className="ask-sprig-modes" role="group" aria-label="Choose how Sprig can help">
        <div>
          <button type="button" className="secondary-button" aria-pressed={mode === 'records'} aria-describedby="sprig-records-description"
            onClick={() => setMode('records')}>My Garden Records</button>
          <p id="sprig-records-description">Find patterns in your saved notes, weather and harvests.</p>
        </div>
        <div>
          <button type="button" className="secondary-button" aria-pressed={mode === 'guidance'} aria-describedby="sprig-guidance-description"
            onClick={() => openGuidance()}>AI Gardening Help and Photos</button>
          <p id="sprig-guidance-description">Chat with AI right here in GOM. Ask about plant ID, pests, diseases, or what a particular plant needs. Add a photo if it helps.</p>
        </div>
      </div>
      {mode === 'guidance' ? <SprigGardenHelp initialQuestion={helpQuestion} onSaveToJournal={props.onSaveToJournal} /> : <>
      <section className="ask-sprig-panel ask-sprig-record-question" aria-labelledby="ask-sprig-question-label">
        <img className="ask-sprig-standing" src={sprigScene} alt="" width={1024} height={1536} />
        <form onSubmit={submit} className="ask-sprig-form">
          <label id="ask-sprig-question-label" htmlFor="ask-sprig-question">
            What would you like Sprig to look for?
          </label>
          <div className="ask-sprig-entry">
            <input
              id="ask-sprig-question"
              type="search"
              value={question}
              maxLength={900}
              onChange={event => setQuestion(event.target.value)}
              placeholder="For example: What should I watch this week?"
            />
            <button type="submit" className="journal-add-button">Ask Sprig</button>
          </div>
        </form>

        <div className="ask-sprig-suggestions" aria-label="Suggested questions">
          {SUGGESTED_QUESTIONS.map(suggestion => (
            <button key={suggestion} type="button" className="secondary-button" onClick={() => ask(suggestion)}>
              {suggestion}
            </button>
          ))}
        </div>
      </section>

      <section className="ask-sprig-answer" aria-live="polite">
        {askedQuestion ? (
          <>
            <div className="ask-sprig-answer-heading">
              <p className="section-label">Sprig looked through your garden</p>
              <h2>{askedQuestion}</h2>
              {!journalMatches && <p>{answers.length > 0 ? `I found ${answers.length === 1 ? 'one thing' : `${answers.length} things`} that may help.` : 'I could not find enough recorded evidence to answer that yet.'}</p>}
            </div>
            {journalMatches ? <SprigJournalMatches key={askedQuestion} question={askedQuestion} garden={props.gardenData} {...journalMatches}
              onOpenEvent={props.onOpenEvent} onOpenReading={props.onOpenWeatherReading} /> : answers.length > 0 ? (
              <div className="sprig-smart-insight-list">
                {answers.map(insight => (
                  <article className="sprig-smart-insight" key={insight.id}>
                    <div className="sprig-smart-insight-heading">
                      <div><p className="sprig-smart-eyebrow">{getSprigInsightFamilyLabel(insight.family)}</p><h3>{insight.title}</h3></div>
                      <span className={`sprig-smart-strength sprig-smart-strength-${insight.strength}`} title={getSprigInsightStrengthDescription(insight.strength)}>{getSprigInsightStrengthLabel(insight.strength)}</span>
                    </div>
                    <p className="sprig-smart-message">{insight.message}</p>
                    <details className="sprig-smart-why">
                      <summary>Why Sprig thinks this may help</summary>
                      <p>{insight.reasoning}</p>
                      {insight.evidence.length > 0 && <div className="sprig-smart-evidence"><p className="sprig-smart-evidence-title">Garden evidence</p><ul>{insight.evidence.map((item, index) => <li key={`${item.recordType}-${item.recordId}-${index}`}><strong>{item.label}</strong>{item.detail ? ` · ${item.detail}` : ''}</li>)}</ul></div>}
                    </details>
                    {insight.actions?.some(action => action.type !== 'none') && <div className="sprig-smart-actions">{insight.actions.filter(action => action.type !== 'none').map((action, index) => <button key={`${action.type}-${index}`} type="button" className="secondary-button" onClick={() => runAction(action, props)}>{action.label}</button>)}</div>}
                  </article>
                ))}
              </div>
            ) : (
              <div className="ask-sprig-no-answer"><p>Try asking about a particular plant, harvest, photograph or Trial—or keep recording the story and ask Sprig again later.</p></div>
            )}
            <button type="button" className="text-button" onClick={() => openGuidance(askedQuestion)}>Ask for general gardening help</button>
          </>
        ) : (
          <div className="ask-sprig-welcome">
            <p className="section-label">From Sprig’s notebook</p>
            <h2>What would you like to understand?</h2>
            <p>{startingObservations.length > 0 ? `I already have ${startingObservations.length === 1 ? 'one observation' : `${startingObservations.length} observations`} worth bringing forward. Ask a question above, or visit everything I have noticed.` : 'As you add records, Sprig can help you look back. You can ask for gardening help from day one.'}</p>
            <button type="button" className="text-button" onClick={() => props.onNavigate('sprig-smart')}>See what Sprig has noticed →</button>
          </div>
        )}
      </section>
      </>}
    </FunctionPageTemplate>
  )
}
