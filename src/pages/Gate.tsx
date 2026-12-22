import { useState, type ReactNode } from 'react'
import { GardenSatchelTrigger } from '../components/layout/GardenLayout'
import SprigMoment from '../components/sprig/SprigMoment'
import { getSprigContextMoment, getSprigDiscovery, getSprigSetbackMoment, readSprigContextMemory, resolveSprigContextMoment, type SprigDiscovery } from '../utils/sprigMoments'
import FunctionPageTemplate from '../components/templates/FunctionPageTemplate'
import { openSprigNavigationItem, type NavigateSprig } from '../components/navigation/openSprigNavigationItem'
import TodayShortcuts from '../components/sprig/TodayShortcuts'
import TodayLiveWidgets from '../components/sprig/TodayLiveWidgets'
import { getSprigInsightHistory } from '../components/sprig/SprigInsightHistory'
import TodaySprigNotices from '../components/sprig/TodaySprigNotices'

import sprigAdultWave from '../images/sprig/sprig-adult-wave.webp'
import sprigSatchel from '../images/sprig/sprig-approved-satchel.webp'


import type {
  GardenData,
  GardenPlan,
} from '../types'

import {
  buildSprigInsights,
  getSprigTodayInsights,
  type SprigInsight,
  type SprigInsightAction,
  type SprigInsightEvidence,
} from '../utils/sprigInsights'

import '../css/gate-intelligence.css'


/* =======================================
   PROPS
======================================= */

interface GateProps {
  onPlanWateringCheck: () => void
  onInsightHistoryChange: (history: NonNullable<GardenData['sprigInsightHistory']>) => void
  gardenData:
    GardenData

  onOpenPlant:
    (
      plantId:
        string,
    ) => void

  onOpenTrial:
    (
      trialId:
        string,
    ) => void

  onComparePlants:
    (
      plantIds:
        string[],
    ) => void

  onOpenPlan:
    (
      planId:
        string,
      date:
        string,
    ) => void

  onAddPlant:
    () => void

  onAddEntry:
    () => void

  onRecordHarvest: () => void
  onOpenHarvest: (id: string) => void
  onQuickObservation: () => void
  onOpenCompostBatch: (id: string) => void
  onOpenSetbackEvent: (id: string) => void
  onOpenSetbackNote: (id: string) => void
  firstPlantMoment?: ReactNode
  gardenerNickname?: string

  onNavigate: NavigateSprig
}


/* =======================================
   LOCAL DATE HELPERS
======================================= */

function getLocalDateKey(
  date:
    Date,
):
  string {
  const year =
    date.getFullYear()

  const month =
    String(
      date.getMonth() +
      1,
    ).padStart(
      2,
      '0',
    )

  const day =
    String(
      date.getDate(),
    ).padStart(
      2,
      '0',
    )

  return `${year}-${month}-${day}`
}


function parseLocalDate(
  value:
    string,
):
  Date | null {
  const parts =
    value
      .slice(
        0,
        10,
      )
      .split(
        '-',
      )
      .map(
        Number,
      )


  const year =
    parts[0]

  const month =
    parts[1]

  const day =
    parts[2]


  if (
    !year ||
    !month ||
    !day
  ) {
    return null
  }


  const date =
    new Date(
      year,
      month - 1,
      day,
    )


  if (
    Number.isNaN(
      date.getTime(),
    )
  ) {
    return null
  }


  return date
}


function formatPlanDate(
  value:
    string,
):
  string {
  const date =
    parseLocalDate(
      value,
    )


  if (
    !date
  ) {
    return value
  }


  const today =
    new Date()

  today.setHours(
    0,
    0,
    0,
    0,
  )


  const tomorrow =
    new Date(
      today,
    )

  tomorrow.setDate(
    tomorrow.getDate() +
    1,
  )


  if (
    getLocalDateKey(
      date,
    ) ===
    getLocalDateKey(
      today,
    )
  ) {
    return 'Today'
  }


  if (
    getLocalDateKey(
      date,
    ) ===
    getLocalDateKey(
      tomorrow,
    )
  ) {
    return 'Tomorrow'
  }


  const difference =
    Math.round(
      (
        date.getTime() -
        today.getTime()
      ) /
      (
        1000 *
        60 *
        60 *
        24
      ),
    )


  if (
    difference >
      1 &&
    difference <
      7
  ) {
    return date.toLocaleDateString(
      'en-AU',
      {
        weekday:
          'long',
      },
    )
  }


  return date.toLocaleDateString(
    'en-AU',
    {
      day:
        'numeric',

      month:
        'short',

      year:
        date.getFullYear() !==
        today.getFullYear()
          ? 'numeric'
          : undefined,
    },
  )
}


/* =======================================
   GREETING
======================================= */

function getGreeting():
  string {
  const hour =
    new Date()
      .getHours()


  if (
    hour <
    12
  ) {
    return 'Good morning'
  }


  if (
    hour <
    17
  ) {
    return 'Good afternoon'
  }


  return 'Good evening'
}


/* =======================================
   PLAN DISPLAY
======================================= */

function getPlanIcon(
  plan:
    GardenPlan,
):
  string {
  switch (
    plan.kind
  ) {
    case 'sow':
      return '🌱'

    case 'plant':
      return '🌿'

    case 'plant-out':
      return '🪴'

    case 'move':
      return '↗️'

    case 'feed':
      return '🥄'

    case 'treat':
      return '🩹'

    case 'harvest':
      return '🧺'

    case 'buy':
      return '🛒'

    case 'garden-task':
      return '🧤'

    default:
      return '🍃'
  }
}


function getUpcomingPlans(
  gardenData:
    GardenData,
):
  GardenPlan[] {
  const todayKey =
    getLocalDateKey(
      new Date(),
    )


  return (
    gardenData.plans ??
    []
  )
    .filter(
      plan =>
        plan.status ===
          'planned' &&
        Boolean(
          plan.date,
        ) &&
        plan.date >=
          todayKey,
    )
    .sort(
      (
        left,
        right,
      ) =>
        left.date.localeCompare(
          right.date,
        ),
    )
    .slice(
      0,
      3,
    )
}


/* =======================================
   GARDEN MEMORY
======================================= */

function gardenHasStarted(
  gardenData:
    GardenData,
):
  boolean {
  return (
    gardenData
      .plantStories
      .length >
      0 ||
    gardenData
      .events
      .length >
      0 ||
    gardenData
      .harvests
      .length >
      0 ||
    gardenData
      .growingPlaces
      .length >
      0 ||
    (
      gardenData.plans ??
      []
    ).length >
      0 ||
    (
      gardenData
        .gardenTrials ??
      []
    ).length >
      0 ||
    (
      gardenData
        .gardenNotes ??
      []
    ).length >
      0 ||
    (
      gardenData
        .plantReferences ??
      []
    ).length >
      0 ||
    (
      gardenData
        .savedKnowledgeSources ??
      []
    ).length >
      0 ||
    (
      gardenData
        .galleryPhotos ??
      []
    ).length >
      0
  )
}


/* =======================================
   INSIGHT SELECTION
======================================= */

function chooseTodayInsights(
  allInsights:
    ReturnType<
      typeof buildSprigInsights
    >,
):
  SprigInsight[] {
  // A raw age calculation is useful on the Plant Story, not as an unsolicited
  // Today suggestion (especially immediately after the user created it).
  return getSprigTodayInsights({
    ...allInsights,
    insights: allInsights.insights.filter(insight => insight.family !== 'garden-maths'),
  })
}


/* =======================================
   COMPONENT
======================================= */

export default function Gate({
  gardenData,
  onInsightHistoryChange,
  onPlanWateringCheck,

  onOpenPlant,

  onOpenTrial,

  onComparePlants,

  onOpenPlan,

  onAddPlant,

  onAddEntry,

  onRecordHarvest,
  onOpenHarvest,
  onQuickObservation,
  onOpenCompostBatch,
  onOpenSetbackEvent,
  onOpenSetbackNote,
  firstPlantMoment,
  gardenerNickname = '',

  onNavigate,
}: GateProps) {
  /*
   * Garden data can be updated deeply while retaining its outer object.
   * Rebuild on each Today render so a newly saved Moment, Harvest or photo
   * cannot leave the previous memoised conclusions on screen.
   */
  const intelligence =
    buildSprigInsights(
      gardenData,
    )


  const insightHistory = getSprigInsightHistory(gardenData.sprigInsightHistory, onInsightHistoryChange)
  const [comparison, setComparison] = useState<SprigDiscovery | null>(null)
  const [momentClosed, setMomentClosed] = useState(false)
  const [contextMemory, setContextMemory] = useState(readSprigContextMemory)
  const setback = !firstPlantMoment && !momentClosed && !comparison
    ? getSprigSetbackMoment(gardenData, contextMemory, getLocalDateKey(new Date()))
    : undefined
  const discovery = !setback && !momentClosed && !comparison ? getSprigDiscovery(gardenData, new Set()) : undefined
  const eligibleDiscovery = !firstPlantMoment && discovery && !insightHistory.entries[discovery.insight.id] ? discovery : undefined
  const context = !firstPlantMoment && !setback && !eligibleDiscovery && !comparison && !momentClosed
    ? getSprigContextMoment(gardenData, contextMemory, getLocalDateKey(new Date()))
    : undefined

  const todayInsights = chooseTodayInsights({
    ...intelligence,
    insights: intelligence.insights.filter(insightHistory.isVisible),
  })


  const upcomingPlans =
    getUpcomingPlans(
      gardenData,
    )


  const hasStarted =
    gardenHasStarted(
      gardenData,
    )


  function handleInsightAction(
    action:
      SprigInsightAction,
  ) {
    switch (
      action.type
    ) {
      case 'open-plant':
        if (
          action.plantStoryId
        ) {
          onOpenPlant(
            action.plantStoryId,
          )
        }

        return


      case 'compare-plants':
        if (
          action
            .plantStoryIds
            ?.length
        ) {
          onComparePlants(
            action.plantStoryIds,
          )
        }

        return


      case 'open-trial':
        if (
          action.gardenTrialId
        ) {
          onOpenTrial(
            action.gardenTrialId,
          )
        }

        return


      case 'open-gallery':
        onNavigate(
          'garden-gallery',
        )

        return


      case 'open-calendar':
        onNavigate(
          'calendar',
        )

        return


      case 'open-harvests':
        onNavigate(
          'harvest',
        )

        return


      case 'open-journal':
        onNavigate(
          'journal',
        )

        return


      case 'none':
      default:
        return
    }
  }


  function handleEvidenceOpen(
    evidence:
      SprigInsightEvidence,
  ) {
    switch (
      evidence.recordType
    ) {
      case 'plant-story':
        onOpenPlant(
          evidence.recordId,
        )

        return


      case 'garden-trial':
        onOpenTrial(
          evidence.recordId,
        )

        return


      default:
        return
    }
  }


  function evidenceCanOpen(
    evidence:
      SprigInsightEvidence,
  ):
    boolean {
    return (
      evidence.recordType ===
        'plant-story' ||
      evidence.recordType ===
        'garden-trial'
    )
  }


  return (
    <FunctionPageTemplate
      activePage="gate"
      onNavigate={onNavigate}
      pageId="garden-today-top"
      pageAs="div"
      className="gate-page sprig-today-page garden-category-page"
      headerClassName="sprig-today-header"
      eyebrow="Garden Gate"
      title={gardenerNickname ? <>{getGreeting()}, <bdi>{gardenerNickname}</bdi></> : getGreeting()}
      intro={new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}
      showBackToTop={false}
      headerActions={
        <>
          <img className="sprig-today-avatar" src={sprigAdultWave} alt="" width={352} height={528} />
          <GardenSatchelTrigger className="garden-gate-satchel">
            <svg className="garden-gate-satchel-art" aria-hidden="true" viewBox="0 0 312 288">
              <defs>
                <clipPath id="garden-gate-satchel-outline">
                  <path clipRule="evenodd" d="M22 102 C17 92 26 73 44 60 C74 39 112 11 154 6 C184 0 210 13 225 36 C240 56 251 91 268 107 L272 118 L260 126 L270 138 L270 155 C289 166 294 177 302 218 L295 224 L277 209 L265 197 L266 241 C268 258 248 271 224 276 C184 286 127 281 82 274 C40 271 14 265 9 246 C5 225 9 203 15 186 L23 164 C10 148 14 130 22 102 Z M50 72 C84 51 124 21 158 16 C173 13 186 20 195 33 C205 52 215 75 217 90 C180 88 123 79 86 74 Z" />
                </clipPath>
              </defs>
              <image href={sprigSatchel} width="312" height="288" clipPath="url(#garden-gate-satchel-outline)" />
            </svg>
            <span>Open Satchel</span>
          </GardenSatchelTrigger>
        </>
      }
    >
        <button type="button" className="garden-satchel-search" onClick={() => onNavigate('search')}>
          <span aria-hidden="true">🔎</span>
          <span>Search Garden of Mine…</span>
        </button>

        {firstPlantMoment}
        {setback && <SprigMoment mood="peek" line={setback.line}
          onDismiss={() => {
            setMomentClosed(true)
            setContextMemory(resolveSprigContextMoment(contextMemory, setback.id))
          }}
          action={{ label: setback.actionLabel, onClick: () => {
            setMomentClosed(true)
            setContextMemory(resolveSprigContextMoment(contextMemory, setback.id))
            if (setback.kind === 'poor-harvest') onOpenHarvest(setback.targetId)
            else if (setback.kind === 'garden-event') onOpenSetbackEvent(setback.targetId)
            else if (setback.kind === 'garden-note') onOpenSetbackNote(setback.targetId)
            else onOpenPlant(setback.targetId)
          } }} />}
        {context && <SprigMoment mood={context.kind === 'trial' || context.kind === 'watering-check' ? 'curious' : 'peek'}
          line={context.kind === 'watering-check' && gardenerNickname ? gardenerNickname + ', your' + context.line.slice(4) : context.line}
          onDismiss={() => setContextMemory(resolveSprigContextMoment(contextMemory, context.id))}
          action={{ label: context.actionLabel, onClick: () => {
            setContextMemory(resolveSprigContextMoment(contextMemory, context.id))
            if (context.kind === 'plan' || context.kind === 'watering-check') onOpenPlan(context.targetId, context.date)
            else if (context.kind === 'trial') onOpenTrial(context.targetId)
            else onOpenCompostBatch(context.targetId)
          } }} />}
        {eligibleDiscovery && <SprigMoment mood="curious" line={gardenerNickname && eligibleDiscovery.line.startsWith('Hang on…')
          ? gardenerNickname + ', hang on…' + eligibleDiscovery.line.slice('Hang on…'.length)
          : eligibleDiscovery.line}
          onDismiss={() => {
            setMomentClosed(true)
            insightHistory.setStatus(eligibleDiscovery.insight, 'put-aside')
          }}
          action={{ label: 'Compare harvests', onClick: () => {
            setComparison(eligibleDiscovery)
            insightHistory.setStatus(eligibleDiscovery.insight, 'acknowledged')
          } }} />}
        {comparison && <section className="sprig-moment-compare" aria-label="Compare harvests">
          <h2>{comparison.insight.title}</h2>
          <ul>{[comparison.first, comparison.second].map(item => <li key={item.record.id}>
            <button type="button" className="text-button" onClick={() => onOpenHarvest(item.record.id)}>
              {item.name} · {item.quantities.display} · {item.record.date}
            </button>
          </li>)}</ul>
          <p>{comparison.insight.reasoning}</p>
          <button type="button" className="text-button" onClick={() => {
            setMomentClosed(true)
            setComparison(null)
          }}>Close comparison</button>
        </section>}

        {/* =====================================
            QUICK ACTIONS
        ====================================== */}

        <TodayShortcuts onShortcut={item => {
          switch (item.id) {
            case 'quick-journal': onAddEntry(); break
            case 'quick-plant': onAddPlant(); break
            case 'quick-harvest': onRecordHarvest(); break
            case 'quick-observation': onQuickObservation(); break
            default: openSprigNavigationItem(item, onNavigate)
          }
        }} />
        <TodayLiveWidgets garden={gardenData} onNavigate={onNavigate} onOpenPlan={onOpenPlan} onPlanWateringCheck={onPlanWateringCheck} />


        {/* =====================================
            FIRST GARDEN
        ====================================== */}

        {
          !hasStarted && (
            <section
              className="sprig-first-garden"
              aria-labelledby="sprig-first-garden-title"
            >
              <div className="sprig-first-garden-copy">
                <p className="sprig-today-kicker">
                  🌱 Welcome to your garden
                </p>

                <h2 id="sprig-first-garden-title">
                  We can start anywhere.
                </h2>

                <p>
                  You do not need to set Garden of Mine up
                  perfectly before you use it.
                  Begin with whatever is already
                  happening in your garden.
                </p>
              </div>


              <div className="sprig-first-steps">
                <button
                  type="button"
                  className="sprig-first-step"
                  onClick={
                    onAddPlant
                  }
                >
                  <span className="sprig-first-step-number">
                    1
                  </span>

                  <span>
                    <strong>
                      Add something growing
                    </strong>

                    <small>
                      Give a plant, crop or planting
                      its first Plant Story.
                    </small>
                  </span>
                </button>


                <button
                  type="button"
                  className="sprig-first-step"
                  onClick={
                    onAddEntry
                  }
                >
                  <span className="sprig-first-step-number">
                    2
                  </span>

                  <span>
                    <strong>
                      Record what happens
                    </strong>

                    <small>
                      Photos, changes, weather,
                      problems and little moments
                      can all become part of the
                      garden&apos;s memory.
                    </small>
                  </span>
                </button>


                <button
                  type="button"
                  className="sprig-first-step"
                  onClick={
                    () =>
                      onNavigate(
                        'calendar',
                      )
                  }
                >
                  <span className="sprig-first-step-number">
                    3
                  </span>

                  <span>
                    <strong>
                      Plan what comes next
                    </strong>

                    <small>
                      Calendar &amp; Planning keeps
                      future intentions separate
                      from what actually happened.
                    </small>
                  </span>
                </button>
              </div>


              <div className="sprig-first-garden-note">
                <span aria-hidden="true">
                  🍃
                </span>

                <p>
                  As your records grow, I&apos;ll
                  begin noticing timing,
                  comparisons and patterns from
                  your own garden. I&apos;ll be
                  careful about the difference
                  between something I&apos;ve seen
                  once and something your garden
                  has repeated.
                </p>
              </div>
            </section>
          )
        }


        {/* =====================================
            SPRIG NOTICES
        ====================================== */}

        {hasStarted && <TodaySprigNotices garden={gardenData} insights={todayInsights} history={insightHistory}
          onAction={handleInsightAction} canOpenEvidence={evidenceCanOpen} onEvidence={handleEvidenceOpen} />}

        {/* =====================================
            COMING UP
        ====================================== */}

        {
          upcomingPlans.length >
            0 && (
            <section
              className="sprig-coming-up-section"
              aria-labelledby="sprig-coming-up-title"
            >
              <div className="sprig-today-section-heading">
                <div>
                  <p className="sprig-today-kicker">
                    Calendar &amp; Planning
                  </p>

                  <h2 id="sprig-coming-up-title">
                    Coming up
                  </h2>
                </div>

                <button
                  type="button"
                  className="sprig-today-text-button"
                  onClick={
                    () =>
                      onNavigate(
                        'calendar',
                      )
                  }
                >
                  Calendar
                </button>
              </div>


              <div className="sprig-plan-list">
                {
                  upcomingPlans.map(
                    plan => (
                      <button
                        key={
                          plan.id
                        }
                        type="button"
                        className="sprig-plan-card"
                        onClick={
                          () =>
                            onOpenPlan(
                              plan.id,
                              plan.date,
                            )
                        }
                      >
                        <span
                          className="sprig-plan-icon"
                          aria-hidden="true"
                        >
                          {
                            getPlanIcon(
                              plan,
                            )
                          }
                        </span>

                        <span className="sprig-plan-copy">
                          <small>
                            {
                              formatPlanDate(
                                plan.date,
                              )
                            }
                          </small>

                          <strong>
                            {
                              plan.title
                            }
                          </strong>
                        </span>

                        <span
                          className="sprig-plan-arrow"
                          aria-hidden="true"
                        >
                          ›
                        </span>
                      </button>
                    ),
                  )
                }
              </div>
            </section>
          )
        }


        {/* =====================================
            SIMPLE DESTINATION STRIP
        ====================================== */}

        {
          hasStarted && (
            <section
              className="sprig-garden-shortcuts"
              aria-label="Garden destinations"
            >
              <button
                type="button"
                onClick={
                  () =>
                    onNavigate(
                      'plants',
                    )
                }
              >
                <span>
                  🌱
                </span>

                <span>
                  <strong>
                    Plants
                  </strong>

                  <small>
                    {
                      gardenData
                        .plantStories
                        .length
                    }{' '}
                    {
                      gardenData
                        .plantStories
                        .length ===
                      1
                        ? 'story'
                        : 'stories'
                    }
                  </small>
                </span>
              </button>


              <button
                type="button"
                onClick={
                  () =>
                    onNavigate(
                      'calendar',
                    )
                }
              >
                <span>
                  🗓️
                </span>

                <span>
                  <strong>
                    Calendar
                  </strong>

                  <small>
                    Plans &amp; garden history
                  </small>
                </span>
              </button>


            </section>
          )
        }
    </FunctionPageTemplate>
  )
}
