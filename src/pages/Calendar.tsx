import { gardenMapHash } from '../components/navigation/appNavigation'
import PlantingSoilCare from '../components/knowledge/PlantingSoilCare'
import { PlantingHistory } from '../components/knowledge/PlantingHistory'
import { describePlantingPlace } from '../utils/placePlanting'
import SowingGuide from '../components/knowledge/SowingGuide'
import type { PlantingTrialDraft } from '../components/knowledge/PlantingCompanions'
import GardenWeek from '../components/knowledge/GardenWeek'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
  
  import type {
    KeyboardEvent,
  } from 'react'
  
  import GardenTimingCalculator from '../components/GardenTimingCalculator'
import FunctionPageTemplate from '../components/templates/FunctionPageTemplate'
import FormTemplate from '../components/templates/FormTemplate'
  
  import '../css/calendar.css'
  
  import type {
    GardenData,
    GardenEvent,
    GardenPlan,
    GardenPlanKind,
    GardenPlanStatus,
    GardenPlanTimingReference,
    HarvestRecord,
    GrowingPlace,
    PlantStory,
    PurchaseRecord,
  } from '../types'
  
  import type {
    AppPage,
  } from '../types/navigation'
  
  import {
    buildCalendarIndex,
    getCalendarItemsForDate,
    searchCalendarItems,
  } from '../utils/calendarUtils'
  
  import type {
    CalendarItem,
    CalendarTimeType,
  } from '../utils/calendarUtils'
  
  
  import WeatherDateContext from '../components/weather/WeatherDateContext'
  import HistoricalWeatherAction from '../components/weather/HistoricalWeatherAction'
  import useLocalForecast from '../hooks/useLocalForecast'
  import useHistoricalWeather from '../hooks/useHistoricalWeather'
  import { forecastLocationKey, shiftWeatherDate } from '../utils/localWeatherForecast'
  import { indexWeatherByDate } from '../utils/weatherEvidence'
  import { addHistoricalWeather, effectiveWeatherMeasurements } from '../utils/weatherReadings'
  import type { GardenWeatherReading, HistoricalWeatherDay } from '../types'
  import { isWateringCheck, WATERING_CHECK_LABEL, type WateringCheckDraft } from '../utils/wateringChecks'

  interface CalendarProps {
    onOpenCompostBatch?: (id: string) => void
    onAddPlans: (plans: GardenPlan[]) => Promise<boolean>
    onSavePlace: (place: GrowingPlace) => Promise<boolean>
    onPlantingTrial: (draft: PlantingTrialDraft) => void
    onExplorePlanting: (question: string) => void
    gardenData: GardenData
    onOpenWeatherReading: (id: string) => void
    onSaveWeatherReadings: (readings: GardenWeatherReading[]) => void
  
    /*
     * Optional navigation doorway.
     *
     * Search can ask Calendar to reveal one
     * exact day or one exact Garden Plan.
     *
     * These are transient navigation values,
     * not persisted Calendar data.
     */
    initialDate?: string | null
  
    initialPlanId?: string | null
  
    onDestinationConsumed?: () => void
    initialWateringCheck?: WateringCheckDraft
    onWateringCheckConsumed?: () => void
  
    onAddPlan: (
      plan: GardenPlan,
    ) => void
  
    onUpdatePlan: (
      plan: GardenPlan,
    ) => void
  
    onRecordPlan: (
      plan: GardenPlan,
    ) => void
  
    onNavigate: (
      page: AppPage,
    ) => void
  
    onOpenPlant: (
      plantId: string,
    ) => void
  
    onOpenJournalEntry: (
      eventId: string,
    ) => void
  
    onOpenHarvest: (
      harvestId: string,
    ) => void
  
    onOpenPurchase: (
      purchaseId: string,
    ) => void
  
    onOpenGrowingPlace: (
      growingPlaceId: string,
    ) => void
  
    onOpenGrowingRecipe: (
      growingSetupId: string,
    ) => void
  }
  
  
  type CalendarFilter =
    CalendarTimeType
  
  
  type PlanDateMode =
    | 'single'
    | 'range'
  
    type PlantOutPlanSubjectMode =
    | 'existing'
    | 'new'


  type DayStoryGroupId =
    | 'recorded'
    | 'expected'
    | 'planned-active'
    | 'planned-recorded'
    | 'planned-not-done'
  
  
  interface DayStoryGroup {
    id: DayStoryGroupId
    timeType: CalendarTimeType
    label: string
    heading: string
    items: CalendarItem[]
  }
  
  
  const CALENDAR_FILTERS:
    Array<{
      id: CalendarFilter
      label: string
      icon: string
    }> = [
      {
        id: 'recorded',
        label: 'Recorded',
        icon: '●',
      },
  
      {
        id: 'expected',
        label: 'Expected',
        icon: '○',
      },
  
      {
        id: 'planned',
        label: 'Planned',
        icon: '◇',
      },
    ]
  
  
  const ALL_CALENDAR_FILTERS:
    CalendarFilter[] = [
      'recorded',
      'expected',
      'planned',
    ]
  
  
  const GARDEN_PLAN_KIND_OPTIONS:
    Array<{
      id: GardenPlanKind
      label: string
      icon: string
    }> = [
      {
        id: 'sow',
        label: 'Sow',
        icon: '🌱',
      },
  
      {
        id: 'plant',
        label: 'Plant',
        icon: '🪴',
      },
  
      {
        id: 'plant-out',
        label: 'Plant out',
        icon: '🌿',
      },
  
      {
        id: 'move',
        label: 'Move',
        icon: '↗',
      },
  
      {
        id: 'feed',
        label: 'Feed',
        icon: '🌾',
      },
  
      {
        id: 'treat',
        label: 'Treat',
        icon: '🧴',
      },
  
      {
        id: 'harvest',
        label: 'Harvest',
        icon: '🧺',
      },
  
      {
        id: 'buy',
        label: 'Buy',
        icon: '🛒',
      },
  
      {
        id: 'garden-task',
        label: 'Garden task',
        icon: '📌',
      },
  
      {
        id: 'other',
        label: 'Something else',
        icon: '✎',
      },
    ]
  
  
  function planKindCreatesFuturePlant(
    kind: GardenPlanKind,
  ): boolean {
    return (
      kind === 'sow' ||
      kind === 'plant'
    )
  }
  
  
  function planKindUsesExistingPlants(
    kind: GardenPlanKind,
  ): boolean {
    return (
      kind === 'plant-out' ||
      kind === 'move' ||
      kind === 'feed' ||
      kind === 'treat' ||
      kind === 'harvest'
    )
  }
  
  
  function planKindCanUseGrowingPlace(
    kind: GardenPlanKind,
  ): boolean {
    return (
      kind === 'sow' ||
      kind === 'plant' ||
      kind === 'plant-out' ||
      kind === 'move' ||
      kind === 'feed' ||
      kind === 'treat' ||
      kind === 'garden-task' ||
      kind === 'other'
    )
  }
  
  
  function planKindCanUseGrowingSetup(
    kind: GardenPlanKind,
  ): boolean {
    return (
      kind === 'sow' ||
      kind === 'plant' ||
      kind === 'plant-out'
    )
  }
  
  
  function planKindCanProjectHarvest(
    kind: GardenPlanKind,
  ): boolean {
    return (
      kind === 'sow' ||
      kind === 'plant' ||
      kind === 'plant-out'
    )
  }
  
  
  function planKindUsesGeneratedTitle(
    kind: GardenPlanKind,
  ): boolean {
    return (
      kind === 'sow' ||
      kind === 'plant' ||
      kind === 'plant-out' ||
      kind === 'move' ||
      kind === 'feed' ||
      kind === 'treat' ||
      kind === 'harvest'
    )
  }
  
  
  /*
   * App owns the Plan → Reality destination.
   *
   * Calendar does not decide whether reality
   * becomes a Plant Story, Journal Event,
   * Harvest or Purchase.
   */
  function planKindCanRecordReality(
    kind: GardenPlanKind,
  ): boolean {
    return GARDEN_PLAN_KIND_OPTIONS.some(
      option =>
        option.id ===
        kind,
    )
  }
  
  
  function getPlanTimingReference(
    kind: GardenPlanKind,
  ): GardenPlanTimingReference | undefined {
    switch (
      kind
    ) {
      case 'sow':
        return 'sown'
  
      case 'plant':
        return 'planted'
  
      case 'plant-out':
        return 'planted-out'
  
      default:
        return undefined
    }
  }
  
  
  function getGeneratedPlanVerb(
    kind: GardenPlanKind,
  ): string {
    switch (
      kind
    ) {
      case 'sow':
        return 'Sow'
  
      case 'plant':
        return 'Plant'
  
      case 'plant-out':
        return 'Plant out'
  
      case 'move':
        return 'Move'
  
      case 'feed':
        return 'Feed'
  
      case 'treat':
        return 'Treat'
  
      case 'harvest':
        return 'Harvest'
  
      default:
        return ''
    }
  }
  
  
  function getFreePlanPrompt(
    kind: GardenPlanKind,
  ): string {
    switch (
      kind
    ) {
      case 'buy':
        return 'What are you planning to buy?'
  
      case 'garden-task':
        return 'What are you planning to do?'
  
      case 'other':
        return 'What are you planning?'
  
      default:
        return 'What are you planning?'
    }
  }
  
  
  function getFreePlanPlaceholder(
    kind: GardenPlanKind,
  ): string {
    switch (
      kind
    ) {
      case 'buy':
        return 'e.g. Buy another bag of potting mix'
  
      case 'garden-task':
        return 'e.g. Refresh the west garden bed'
  
      case 'other':
        return 'What do you have in mind?'
  
      default:
        return 'What do you have in mind?'
    }
  }
  
  
  function getPlanStatusLabel(
    status: GardenPlanStatus,
  ): string {
    switch (
      status
    ) {
      case 'planned':
        return 'Still planned'
  
      case 'recorded':
        return 'Recorded in the garden'
  
      case 'not-done':
        return 'Decided not to'
  
      default:
        return 'Planned'
    }
  }
  
  
  function getPlanStatusDescription(
    status: GardenPlanStatus,
  ): string {
    switch (
      status
    ) {
      case 'planned':
        return 'This is still an intention. It has not become garden history.'
  
      case 'recorded':
        return 'Something real was recorded from this Plan. The original intention remains here too.'
  
      case 'not-done':
        return 'You decided not to carry this Plan out. Sprig keeps it so the intention is not erased.'
  
      default:
        return ''
    }
  }
  
  
  function toDateString(
    date: Date,
  ): string {
    const year =
      date.getFullYear()
  
    const month =
      String(
        date.getMonth() + 1,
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
  
  
  function fromDateString(
    value: string,
  ): Date {
    const [
      year,
      month,
      day,
    ] =
      value
        .split('-')
        .map(Number)
  
    return new Date(
      year,
      month - 1,
      day,
    )
  }
  
  
  function formatFullDate(
    value: string,
  ): string {
    return fromDateString(
      value,
    ).toLocaleDateString(
      'en-AU',
      {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      },
    )
  }
  
  
  function formatShortDate(
    value: string,
  ): string {
    return fromDateString(
      value,
    ).toLocaleDateString(
      'en-AU',
      {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      },
    )
  }
  
  
  function formatMonthHeading(
    date: Date,
  ): string {
    return date.toLocaleDateString(
      'en-AU',
      {
        month: 'long',
        year: 'numeric',
      },
    )
  }
  
  
  function getPlantLabel(
    plant: PlantStory,
  ): string {
    if (
      plant.displayName?.trim()
    ) {
      return plant.displayName.trim()
    }
  
    if (
      plant.variety?.trim()
    ) {
      return `${plant.plantName} · ${plant.variety}`
    }
  
    return plant.plantName
  }
  
  
  function getEventTypeLabel(
    event: GardenEvent,
  ): string | undefined {
    if (
      event.type?.trim()
    ) {
      return event.type.trim()
    }
  
    if (
      event.activityTypes?.length
    ) {
      return event.activityTypes.join(
        ', ',
      )
    }
  
    return undefined
  }
  
  
  function getHarvestContext(
    harvest: HarvestRecord,
  ): string | undefined {
    if (
      harvest.customHarvestTypeLabel?.trim()
    ) {
      return harvest.customHarvestTypeLabel.trim()
    }
  
    if (
      harvest.harvestType?.trim()
    ) {
      return harvest.harvestType.trim()
    }
  
    return undefined
  }
  
  
  function getPurchaseContext(
    purchase: PurchaseRecord,
  ): string {
    const parts = [
      purchase.itemName,
      purchase.brand,
  
      purchase.supplier
        ? `from ${purchase.supplier}`
        : undefined,
    ].filter(
      (
        value,
      ): value is string =>
        Boolean(
          value?.trim(),
        ),
    )
  
    return parts.join(
      ' · ',
    )
  }
  
  
  function getMonthCalendarDates(
    month: Date,
  ): Date[] {
    const firstOfMonth =
      new Date(
        month.getFullYear(),
        month.getMonth(),
        1,
      )
  
    const leadingDays =
      (
        firstOfMonth.getDay() +
        6
      ) %
      7
  
    const gridStart =
      new Date(
        firstOfMonth,
      )
  
    gridStart.setDate(
      firstOfMonth.getDate() -
        leadingDays,
    )
  
    return Array.from(
      {
        length: 42,
      },
      (
        _,
        index,
      ) => {
        const date =
          new Date(
            gridStart,
          )
  
        date.setDate(
          gridStart.getDate() +
            index,
        )
  
        return date
      },
    )
  }
  
  
  function getTimeTypeLabel(
    timeType: CalendarTimeType,
  ): string {
    switch (
      timeType
    ) {
      case 'recorded':
        return 'Recorded'
  
      case 'expected':
        return 'Expected'
  
      case 'planned':
        return 'Planned'
  
      default:
        return 'Garden moment'
    }
  }
  
  
  function getCalendarItemLifecycleLabel(
    item: CalendarItem,
  ): string {
    if (
      item.sourceType !==
      'plan'
    ) {
      return getTimeTypeLabel(
        item.timeType,
      )
    }
  
  
    if (
      item.planRole ===
      'possibility'
    ) {
      return 'Planned possibility'
    }
  
  
    switch (
      item.planStatus
    ) {
      case 'recorded':
        return 'Recorded from a Plan'
  
      case 'not-done':
        return 'Decided not to'
  
      case 'planned':
      default:
        return 'Still planned'
    }
  }
  
  
  function getCalendarItemIcon(
    item: CalendarItem,
  ): string {
    switch (
      item.kind
    ) {
      case 'sown':
        return '🌱'
  
      case 'planted':
      case 'planted-out':
        return '🪴'
  
      case 'completed':
        return '🍂'
  
      case 'photo':
        return '📷'
  
      case 'growing-place-change':
      case 'growing-setup-change':
      case 'growing-change':
        return '🌿'
  
      case 'journal-event':
        return '📖'
  
      case 'harvest':
      case 'expected-harvest':
        return '🧺'
  
      case 'purchase':
        return '🛒'
  
      case 'plan':
        return '📅'
  
      default:
        return '•'
    }
  }
  
  
  function getSourceLabel(
    item: CalendarItem,
  ): string {
    if (
      item.sourceLabel?.trim()
    ) {
      return item.sourceLabel.trim()
    }
  
    switch (
      item.sourceType
    ) {
      case 'plant-story':
      case 'plant-photo':
        return 'Plant Story'
  
      case 'growing-history':
        return 'Growing Journey'
  
      case 'journal':
        return 'Garden Journal'
  
      case 'harvest':
        return 'Harvest Record'
  
      case 'purchase':
        return 'Purchase Record'
  
      case 'plan':
        return 'Garden Plan'
  
      default:
        return 'Sprig'
    }
  }
  
  
  /* =======================================
     CALENDAR
  ======================================= */
  
  function Calendar({
    gardenData,
    onAddPlans,
    onSavePlace,
    onPlantingTrial,
    onExplorePlanting,
    onOpenWeatherReading,
    onSaveWeatherReadings,
    initialDate,
    initialPlanId,
    onDestinationConsumed,
    initialWateringCheck,
    onWateringCheckConsumed,
    onAddPlan,
    onUpdatePlan,
    onRecordPlan,
    onNavigate,
    onOpenCompostBatch,
    onOpenPlant,
    onOpenJournalEntry,
    onOpenHarvest,
    onOpenPurchase,
    onOpenGrowingPlace,
    onOpenGrowingRecipe,
  }: CalendarProps) {
    const calculatorSectionRef =
      useRef<HTMLElement | null>(
        null,
      )
    const [fieldView, setFieldView] = useState<'calendar' | 'sow' | 'week' | 'care'>(() =>
      window.location.hash.startsWith('#sprig-planting-soil-care') ? 'care' :
      window.location.hash === '#sprig-weekly-spread' ? 'week' :
        window.location.hash.startsWith('#sprig-when-to-sow') ? 'sow' : 'calendar',
    )
    const [guideRequest, setGuideRequest] = useState(() => window.location.hash.split('?')[1] ?? '')
    const guideParams = new URLSearchParams(guideRequest)
    useEffect(() => {
      const openGuide = () => {
        const hash = window.location.hash
        if (hash === '#sprig-sowing-harvest-calculator') {
          setFieldView('calendar')
          requestAnimationFrame(() => {
            calculatorSectionRef.current?.scrollIntoView({ block: 'start' })
            window.history.replaceState(null, '', window.location.pathname + window.location.search)
          })
          return
        }
        if (hash === '#sprig-calendar-home') {
          setFieldView('calendar')
        } else if (hash.startsWith('#sprig-planting-soil-care')) {
          setGuideRequest(hash.split('?')[1] ?? '')
          setFieldView('care')
        } else if (hash.startsWith('#sprig-when-to-sow')) {
          setGuideRequest(hash.split('?')[1] ?? '')
          setFieldView('sow')
        } else return
        window.history.replaceState(null, '', window.location.pathname + window.location.search)
        requestAnimationFrame(() => document.getElementById('sprig-field-views')?.scrollIntoView({ block: 'start' }))
      }
      openGuide()
      window.addEventListener('hashchange', openGuide)
      return () => window.removeEventListener('hashchange', openGuide)
    }, [])
    const outlook = useLocalForecast(gardenData.weatherLocation)
    const weatherByDate = useMemo(() => indexWeatherByDate(gardenData.weatherReadings ?? []), [gardenData.weatherReadings])
  
    /* =======================================
       CALENDAR DOORWAYS
    ======================================= */
  
    const dayStoryRef = useRef<HTMLElement>(null)
  
  
    /* =======================================
       TODAY
    ======================================= */
  
    const today =
      useMemo(
        () =>
          new Date(),
        [],
      )
  
  
    const todayDate =
      useMemo(
        () =>
          toDateString(
            today,
          ),
        [
          today,
        ],
      )
  
  
    /* =======================================
       ACTIVE MONTH
    ======================================= */
  
    const [
      visibleMonth,
      setVisibleMonth,
    ] =
      useState(
        () =>
          new Date(
            today.getFullYear(),
            today.getMonth(),
            1,
          ),
      )
  
  
    /* =======================================
       SELECTED DAY
    ======================================= */
  
    const [
      selectedDate,
      setSelectedDate,
    ] =
      useState(
        todayDate,
      )

    const monthStart = toDateString(visibleMonth)
    const monthEnd = toDateString(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0))
    const yesterday = shiftWeatherDate(todayDate, -1)
    const monthArchive = useHistoricalWeather(gardenData.weatherLocation, monthStart, monthEnd < yesterday ? monthEnd : yesterday)
    const dayArchive = useHistoricalWeather(gardenData.weatherLocation, selectedDate)
    const historicalByDate = new Map(monthArchive.days?.map(day => [day.date, day]))
    for (const day of dayArchive.days ?? []) historicalByDate.set(day.date, day)
    const [archiveNote, setArchiveNote] = useState<{ date: string; message: string }>()
    const selectedWeather = weatherByDate.get(selectedDate) ?? []
    const selectedEstimate = historicalByDate.get(selectedDate)
    const locationKey = gardenData.weatherLocation ? forecastLocationKey(gardenData.weatherLocation) : undefined
    const hasSavedEstimate = Boolean(locationKey && selectedWeather.some(reading =>
      reading.historicalEstimate?.locationKey === locationKey))
    const previewEstimate = hasSavedEstimate ? undefined : selectedEstimate
    const showDayLookup = dayArchive.available && dayArchive.validRange && !selectedEstimate && !hasSavedEstimate
  
      /* =======================================
       STANDALONE GARDEN CALCULATOR
    ======================================= */

    const [
      calculatorDirection,
      setCalculatorDirection,
    ] =
      useState<
        'forward' |
        'reverse'
      >(
        'forward',
      )


    const [
      calculatorReferenceDate,
      setCalculatorReferenceDate,
    ] =
      useState(
        todayDate,
      )


    const [
      calculatorTargetDate,
      setCalculatorTargetDate,
    ] =
      useState(
        todayDate,
      )


    const [
      calculatorDaysMin,
      setCalculatorDaysMin,
    ] =
      useState<
        number | undefined
      >(
        undefined,
      )


    const [
      calculatorDaysMax,
      setCalculatorDaysMax,
    ] =
      useState<
        number | undefined
      >(
        undefined,
      )


    /*
     * Choosing another day in Calendar gives
     * the standalone calculator a useful new
     * starting point.
     *
     * Once inside the calculator, its date can
     * then be changed independently.
     */
    useEffect(
      () => {
        setCalculatorReferenceDate(
          selectedDate,
        )

        setCalculatorTargetDate(
          selectedDate,
        )
      },
      [
        selectedDate,
      ],
    )


    /* =======================================
       PLAN COMPOSER
    ======================================= */
  
    const [
      isPlanComposerOpen,
      setIsPlanComposerOpen,
    ] =
      useState(
        false,
      )
  
  
    const [
      editingPlanId,
      setEditingPlanId,
    ] =
      useState<string | null>(
        null,
      )
  
  
    const [
      planTitle,
      setPlanTitle,
    ] =
      useState(
        '',
      )
  
  
    const [
      planDate,
      setPlanDate,
    ] =
      useState(
        '',
      )
  
  
    const [
      planDateMode,
      setPlanDateMode,
    ] =
      useState<PlanDateMode>(
        'single',
      )
  
  
    const [
      planEndDate,
      setPlanEndDate,
    ] =
      useState(
        '',
      )
  
  
    const [
      planKind,
      setPlanKind,
    ] =
      useState<GardenPlanKind>(
        'garden-task',
      )
  
  
    const [
      planCustomKindLabel,
      setPlanCustomKindLabel,
    ] =
      useState(
        '',
      )
  
  
    const [
      planNotes,
      setPlanNotes,
    ] =
      useState(
        '',
      )
  
  
    const [
      plannedPlantName,
      setPlannedPlantName,
    ] =
      useState(
        '',
      )
  
  
    const [
      plannedPlantVariety,
      setPlannedPlantVariety,
    ] =
      useState(
        '',
      )
  
  
    const [
      plannedPlantQuantity,
      setPlannedPlantQuantity,
    ] =
      useState(
        '',
      )
  
  
    const [
      selectedPlanPlantIds,
      setSelectedPlanPlantIds,
    ] =
      useState<string[]>(
        [],
      )
  
  
    const [
      selectedPlanPlaceIds,
      setSelectedPlanPlaceIds,
    ] =
      useState<string[]>(
        [],
      )
  
  
    const [
      selectedPlanSetupIds,
      setSelectedPlanSetupIds,
    ] =
      useState<string[]>(
        [],
      )
  
  
    const [
      planTimingDaysMin,
      setPlanTimingDaysMin,
    ] =
      useState<number | undefined>(
        undefined,
      )
  
  
    const [
      planTimingDaysMax,
      setPlanTimingDaysMax,
    ] =
      useState<number | undefined>(
        undefined,
      )
  
  
    const editingPlan =
      useMemo(
        () => {
          if (
            !editingPlanId
          ) {
            return undefined
          }
  
          return (
            gardenData.plans ??
            []
          ).find(
            plan =>
              plan.id ===
              editingPlanId,
          )
        },
        [
          editingPlanId,
          gardenData.plans,
        ],
      )
  
      const [
        plantOutSubjectMode,
        setPlantOutSubjectMode,
      ] =
        useState<PlantOutPlanSubjectMode>(
          'existing',
        )

  
    const isEditingPlan =
      Boolean(
        editingPlan,
      )
  
  
        const isPlantOutPlan =
      planKind ===
      'plant-out'


    const isPlantOutNewPlant =
      isPlantOutPlan &&
      plantOutSubjectMode ===
        'new'


    const isFuturePlantPlan =
      planKindCreatesFuturePlant(
        planKind,
      ) ||
      isPlantOutNewPlant


    const wateringCheck = isWateringCheck({ kind: planKind, customKindLabel: planCustomKindLabel })
    const usesExistingPlants = wateringCheck || (planKindUsesExistingPlants(planKind) && !isPlantOutNewPlant)
  
  
    const canUseGrowingPlace =
      planKindCanUseGrowingPlace(
        planKind,
      )
  
  
    const canUseGrowingSetup =
      planKindCanUseGrowingSetup(
        planKind,
      )
  
  
    const canProjectHarvest =
      planKindCanProjectHarvest(
        planKind,
      )
  
  
    const usesGeneratedTitle =
      planKindUsesGeneratedTitle(
        planKind,
      )
  
  
    const planTimingReference =
      getPlanTimingReference(
        planKind,
      )
  
  
    const canRecordEditingPlan =
      Boolean(
        editingPlan &&
        editingPlan.status ===
          'planned' &&
        planKindCanRecordReality(
          editingPlan.kind,
        ),
      )
  
  
    const selectedPlanPlants =
      useMemo(
        () =>
          selectedPlanPlantIds
            .map(
              plantId =>
                gardenData.plantStories.find(
                  plant =>
                    plant.id ===
                    plantId,
                ),
            )
            .filter(
              (
                plant,
              ): plant is PlantStory =>
                Boolean(
                  plant,
                ),
            ),
        [
          selectedPlanPlantIds,
          gardenData.plantStories,
        ],
      )
  
  
    const generatedFuturePlantSubject =
      useMemo(
        () => {
          const plantName =
            plannedPlantName.trim()
  
          const variety =
            plannedPlantVariety.trim()
  
  
          if (
            plantName &&
            variety
          ) {
            return `${variety} ${plantName}`
          }
  
  
          return (
            variety ||
            plantName
          )
        },
        [
          plannedPlantName,
          plannedPlantVariety,
        ],
      )
  
  
    const generatedExistingPlantSubject =
      useMemo(
        () =>
          selectedPlanPlants
            .map(
              getPlantLabel,
            )
            .join(
              ', ',
            ),
        [
          selectedPlanPlants,
        ],
      )
  
  
    const generatedPlanTitle =
      useMemo(
        () => {
          if (
            !usesGeneratedTitle
          ) {
            return planTitle.trim()
          }
  
  
          const verb =
            getGeneratedPlanVerb(
              planKind,
            )
  
  
          const subject =
            isFuturePlantPlan
              ? generatedFuturePlantSubject
              : generatedExistingPlantSubject
  
  
          if (
            !verb ||
            !subject
          ) {
            return ''
          }
  
  
          return `${verb} ${subject}`
        },
        [
          usesGeneratedTitle,
          planTitle,
          planKind,
          isFuturePlantPlan,
          generatedFuturePlantSubject,
          generatedExistingPlantSubject,
        ],
      )
  
  
    const hasPlanTiming =
      canProjectHarvest &&
      Boolean(
        planTimingReference,
      ) &&
      (
        planTimingDaysMin !==
          undefined ||
        planTimingDaysMax !==
          undefined
      )
  
  
    function resetPlanTiming() {
      setPlanTimingDaysMin(
        undefined,
      )
  
      setPlanTimingDaysMax(
        undefined,
      )
    }
  
  
    function resetPlanRelationships() {
      setPlannedPlantName(
        '',
      )
  
      setPlannedPlantVariety(
        '',
      )
  
      setPlannedPlantQuantity(
        '',
      )
  
      setSelectedPlanPlantIds(
        [],
      )
  
      setSelectedPlanPlaceIds(
        [],
      )
  
      setSelectedPlanSetupIds(
        [],
      )
    }
  
  
    function resetPlanComposer() {
      setEditingPlanId(
        null,
      )

      setPlantOutSubjectMode(
        'existing',
      )
  
      setPlanTitle(
        '',
      )
  
      setPlanDate(
        '',
      )
  
      setPlanDateMode(
        'single',
      )
  
      setPlanEndDate(
        '',
      )
  
      setPlanKind(
        'garden-task',
      )
  
      setPlanCustomKindLabel(
        '',
      )
  
      setPlanNotes(
        '',
      )
  
      resetPlanRelationships()
      resetPlanTiming()
    }
  
  
    function openPlanComposer(
      initialDate?: string,
    ) {
      resetPlanComposer()
  
      setPlanDate(
        initialDate ??
          selectedDate ??
          todayDate,
      )
  
      setIsPlanComposerOpen(
        true,
      )
    }
  
  
    function openWateringCheck(date: string, draft?: WateringCheckDraft) {
      openPlanComposer(date)
      setFieldView('calendar')
      setPlanKind('other')
      setPlanCustomKindLabel(WATERING_CHECK_LABEL)
      setPlanTitle('Check whether to water')
      if (draft?.plantId && gardenData.plantStories.some(plant => plant.id === draft.plantId)) setSelectedPlanPlantIds([draft.plantId])
      if (draft?.placeId && gardenData.growingPlaces.some(place => place.id === draft.placeId)) setSelectedPlanPlaceIds([draft.placeId])
    }

    useEffect(() => {
      if (!initialWateringCheck) return
      openWateringCheck(todayDate, initialWateringCheck)
      onWateringCheckConsumed?.()
    }, [initialWateringCheck])

    function openExistingPlan(
      plan: GardenPlan,
    ) {
      setEditingPlanId(
        plan.id,
      )
      if (
        plan.kind ===
        'plant-out'
      ) {
        const hasExistingPlantStories =
          (
            plan.plantStoryIds ??
            []
          ).length >
          0


        const hasPlannedPlant =
          Boolean(
            plan.plannedPlant,
          )


        setPlantOutSubjectMode(
          !hasExistingPlantStories &&
          hasPlannedPlant
            ? 'new'
            : 'existing',
        )
      } else {
        setPlantOutSubjectMode(
          'existing',
        )
      }
  
      setPlanTitle(
        plan.title ??
          '',
      )
  
      setPlanDate(
        plan.date,
      )
  
      setPlanDateMode(
        plan.endDate
          ? 'range'
          : 'single',
      )
  
      setPlanEndDate(
        plan.endDate ??
          '',
      )
  
      setPlanKind(
        plan.kind,
      )
  
      setPlanCustomKindLabel(
        plan.customKindLabel ??
          '',
      )
  
      setPlanNotes(
        plan.notes ??
          '',
      )
  
      setPlannedPlantName(
        plan.plannedPlant?.plantName ??
          '',
      )
  
      setPlannedPlantVariety(
        plan.plannedPlant?.variety ??
          '',
      )
  
      setPlannedPlantQuantity(
        plan.plannedPlant?.quantity !==
          undefined
          ? String(
              plan.plannedPlant.quantity,
            )
          : '',
      )
  
      setSelectedPlanPlantIds(
        [
          ...(plan.plantStoryIds ??
            []),
        ],
      )
  
      setSelectedPlanPlaceIds(
        [
          ...(plan.growingPlaceIds ??
            []),
        ],
      )
  
      setSelectedPlanSetupIds(
        [
          ...(plan.growingSetupIds ??
            []),
        ],
      )
  
      setPlanTimingDaysMin(
        plan.timingAssumption?.daysMin,
      )
  
      setPlanTimingDaysMax(
        plan.timingAssumption?.daysMax,
      )
  
      setIsPlanComposerOpen(
        true,
      )
    }
      /* =======================================
       EXTERNAL CALENDAR DESTINATION
    ======================================= */

    useEffect(
      () => {
        if (
          !initialDate &&
          !initialPlanId
        ) {
          return
        }


        /*
         * A specific Plan takes priority over a
         * plain date because the Plan itself
         * already owns its intended date.
         */
        const destinationPlan =
          initialPlanId
            ? (
                gardenData.plans ??
                []
              ).find(
                plan =>
                  plan.id ===
                  initialPlanId,
              )
            : undefined


        const destinationDate =
          destinationPlan?.date ??
          initialDate ??
          undefined


        if (
          destinationDate
        ) {
          const destinationDateObject =
            fromDateString(
              destinationDate,
            )


          setVisibleMonth(
            new Date(
              destinationDateObject.getFullYear(),
              destinationDateObject.getMonth(),
              1,
            ),
          )


          setSelectedDate(
            destinationDate,
          )
        }


        if (
          destinationPlan
        ) {
          /*
           * This opens Calendar's existing Plan
           * sheet. Search does not recreate or
           * own any Plan presentation.
           */
          openExistingPlan(
            destinationPlan,
          )


          setSelectedFilters(
            current =>
              current.includes(
                'planned',
              )
                ? current
                : [
                    ...current,
                    'planned',
                  ],
          )
        }


        /*
         * App's doorway values are one-shot.
         *
         * Clearing them prevents an ordinary
         * later Calendar visit from reopening
         * the old Search destination.
         */
        onDestinationConsumed?.()
      },
      [
        initialDate,
        initialPlanId,
      ],
    )
  
    function closePlanComposer() {
      setIsPlanComposerOpen(
        false,
      )
  
      setEditingPlanId(
        null,
      )
    }


  
  
    function choosePlanKind(
      kind: GardenPlanKind,
    ) {
      if (
        kind ===
        planKind
      ) {
        return
      }
  
      setPlanKind(
        kind,
      )
      setPlantOutSubjectMode(
        'existing',
      )
  
      setPlanTitle(
        '',
      )
  
      setPlanCustomKindLabel(
        '',
      )
  
      resetPlanRelationships()
      resetPlanTiming()
    }
  
  
    function togglePlanPlant(
      plantId: string,
    ) {
      setSelectedPlanPlantIds(
        current =>
          current.includes(
            plantId,
          )
            ? current.filter(
                id =>
                  id !==
                  plantId,
              )
            : [
                ...current,
                plantId,
              ],
      )
    }
  
  
    function togglePlanPlace(
      placeId: string,
    ) {
      setSelectedPlanPlaceIds(
        current =>
          current.includes(
            placeId,
          )
            ? current.filter(
                id =>
                  id !==
                  placeId,
              )
            : [
                ...current,
                placeId,
              ],
      )
    }
  
  
    function togglePlanSetup(
      setupId: string,
    ) {
      setSelectedPlanSetupIds(
        current =>
          current.includes(
            setupId,
          )
            ? current.filter(
                id =>
                  id !==
                  setupId,
              )
            : [
                ...current,
                setupId,
              ],
      )
    }
  
  
    /* =======================================
       BUILD PLAN
    ======================================= */
  
    function buildPlanFromComposer():
      GardenPlan | undefined {
      const cleanedTitle =
        generatedPlanTitle.trim()
  
  
      if (
        !cleanedTitle ||
        !planDate
      ) {
        return undefined
      }
  
  
      if (
        planDateMode ===
          'range' &&
        !planEndDate
      ) {
        return undefined
      }
  
  
      const quantityNumber =
        plannedPlantQuantity
          ? Number(
              plannedPlantQuantity,
            )
          : undefined
  
  
      const hasPlannedPlantDetails =
        isFuturePlantPlan &&
        (
          Boolean(
            plannedPlantName.trim(),
          ) ||
          Boolean(
            plannedPlantVariety.trim(),
          ) ||
          (
            quantityNumber !==
              undefined &&
            Number.isFinite(
              quantityNumber,
            ) &&
            quantityNumber >
              0
          )
        )
  
  
        const now =
        new Date()
          .toISOString()


      const basePlan =
        editingPlan


      /*
       * =======================================
       * PLAN SCHEDULE HISTORY
       * =======================================
       *
       * A changed intention is not a garden
       * event.
       *
       * If an existing Plan moves to another
       * date or range, preserve that change
       * inside the Plan itself.
       *
       * Other edits must never manufacture a
       * schedule-history entry.
       */

      const nextEndDate =
        planDateMode ===
          'range' &&
        planEndDate &&
        planEndDate >=
          planDate
          ? planEndDate
          : undefined


      const scheduleChanged =
        Boolean(
          basePlan,
        ) &&
        (
          basePlan?.date !==
            planDate ||
          (
            basePlan?.endDate ??
            undefined
          ) !==
            nextEndDate
        )


      const scheduleHistory =
        basePlan
          ? [
              ...(basePlan.scheduleHistory ??
                []),

              ...(scheduleChanged
                ? [
                    {
                      fromDate:
                        basePlan.date,

                      fromEndDate:
                        basePlan.endDate,

                      toDate:
                        planDate,

                      toEndDate:
                        nextEndDate,

                      changedAt:
                        now,
                    },
                  ]
                : []),
            ]
          : []


      return {
        ...(basePlan ??
          {}),
  
        id:
          basePlan?.id ??
          crypto.randomUUID(),
  
        title:
          cleanedTitle,
  
        date:
          planDate,
  
          endDate:
          nextEndDate,

        kind:
          planKind,
  
        customKindLabel:
          planKind ===
            'other' &&
          planCustomKindLabel.trim()
            ? planCustomKindLabel.trim()
            : undefined,
  
        notes:
          planNotes.trim()
            ? planNotes.trim()
            : undefined,
  
        plantStoryIds:
          usesExistingPlants
            ? [
                ...selectedPlanPlantIds,
              ]
            : [],
  
        growingPlaceIds:
          canUseGrowingPlace
            ? [
                ...selectedPlanPlaceIds,
              ]
            : [],
  
        growingSetupIds:
          canUseGrowingSetup
            ? [
                ...selectedPlanSetupIds,
              ]
            : [],
  
        plannedPlant:
          hasPlannedPlantDetails
            ? {
                plantName:
                  plannedPlantName.trim()
                    ? plannedPlantName.trim()
                    : undefined,
  
                variety:
                  plannedPlantVariety.trim()
                    ? plannedPlantVariety.trim()
                    : undefined,
  
                quantity:
                  quantityNumber !==
                    undefined &&
                  Number.isFinite(
                    quantityNumber,
                  ) &&
                  quantityNumber >
                    0
                    ? quantityNumber
                    : undefined,
  
                seedSowingLocation:
                  planKind === 'sow' && basePlan?.kind === 'sow' &&
                    (!basePlan.plannedPlant?.startMethod || basePlan.plannedPlant.startMethod === 'seed')
                    ? basePlan.plannedPlant?.seedSowingLocation
                    : undefined,

                startMethod:
                  basePlan
                    ?.plannedPlant
                    ?.startMethod,
  
                customStartMethodLabel:
                  basePlan
                    ?.plannedPlant
                    ?.customStartMethodLabel,
              }
            : undefined,
  
        timingAssumption:
          hasPlanTiming &&
          planTimingReference
            ? {
                referenceType:
                  planTimingReference,
  
                daysMin:
                  planTimingDaysMin,
  
                daysMax:
                  planTimingDaysMax,
  
                knowledgeSource:
                  basePlan
                    ?.timingAssumption
                    ?.knowledgeSource ??
                  'gardener',
  
                evidenceCount:
                  basePlan
                    ?.timingAssumption
                    ?.evidenceCount,
              }
            : undefined,
  
            status:
            basePlan?.status ??
            'planned',
  
          scheduleHistory,
          referencePlantStoryId: basePlan?.referencePlantStoryId,
  
          results:
            [
              ...(basePlan?.results ??
                []),
            ],
  
        createdAt:
          basePlan?.createdAt ??
          now,
  
        updatedAt:
          basePlan
            ? now
            : undefined,
      } as GardenPlan
    }
  
  
    /* =======================================
       SAVE PLAN
    ======================================= */
  
    function savePlan() {
      const planToSave =
        buildPlanFromComposer()
  
  
      if (
        !planToSave
      ) {
        return
      }
  
  
      if (
        editingPlan
      ) {
        onUpdatePlan(
          planToSave,
        )
      } else {
        onAddPlan(
          planToSave,
        )
      }
  
  
      const savedDateObject =
        fromDateString(
          planToSave.date,
        )
  
  
      setVisibleMonth(
        new Date(
          savedDateObject.getFullYear(),
          savedDateObject.getMonth(),
          1,
        ),
      )
  
  
      setSelectedDate(
        planToSave.date,
      )
  
  
      setSelectedFilters(
        current =>
          current.includes(
            'planned',
          )
            ? current
            : [
                ...current,
                'planned',
              ],
      )
  
  
      closePlanComposer()
    }
  
  
    /* =======================================
       PLAN → REALITY
    ======================================= */
  
    function recordEditingPlan() {
      if (
        !editingPlan ||
        editingPlan.status !==
          'planned' ||
        !planKindCanRecordReality(
          editingPlan.kind,
        )
      ) {
        return
      }
  
  
      /*
       * Capture edits made to the Plan before
       * reality is opened.
       */
      const currentPlan =
        buildPlanFromComposer()
  
  
      if (
        !currentPlan
      ) {
        return
      }
  
  
      onUpdatePlan(
        currentPlan,
      )
  
  
      closePlanComposer()
  
  
      /*
       * App now chooses the correct real
       * destination:
       *
       * Sow / Plant → Plant Story
       * Move / Feed / Treat / Task → Journal
       * Plant-out → Journal + Growing Journey
       * Harvest → Harvest Record
       * Buy → Purchase Record
       */
      onRecordPlan(
        currentPlan,
      )
    }
  
  
    /* =======================================
       PLAN STATUS
    ======================================= */
  
    function updateEditingPlanStatus(
      status: GardenPlanStatus,
    ) {
      if (
        !editingPlan
      ) {
        return
      }
  
  
      const currentPlan =
        buildPlanFromComposer()
  
  
      if (
        !currentPlan
      ) {
        return
      }
  
  
      onUpdatePlan({
        ...currentPlan,
  
        status,
  
        updatedAt:
          new Date()
            .toISOString(),
      })
  
  
      closePlanComposer()
    }
  
  
    /* =======================================
       FILTERS
    ======================================= */
  
    const [
      selectedFilters,
      setSelectedFilters,
    ] =
      useState<
        CalendarFilter[]
      >(
        ALL_CALENDAR_FILTERS,
      )
  
  
    const isShowingEverything =
      ALL_CALENDAR_FILTERS.every(
        filter =>
          selectedFilters.includes(
            filter,
          ),
      )
  
  
    function toggleFilter(
      filter: CalendarFilter,
    ) {
      setSelectedFilters(
        current => {
          if (
            current.includes(
              filter,
            )
          ) {
            if (
              current.length ===
              1
            ) {
              return current
            }
  
            return current.filter(
              item =>
                item !==
                filter,
            )
          }
  
  
          return [
            ...current,
            filter,
          ]
        },
      )
    }
  
  
    function showEverything() {
      setSelectedFilters(
        ALL_CALENDAR_FILTERS,
      )
    }
  
  
    /* =======================================
       SEARCH
    ======================================= */
  
    const [
      searchQuery,
      setSearchQuery,
    ] =
      useState(
        '',
      )
  
  
    const cleanedSearchQuery =
      searchQuery.trim()
  
  
    /* =======================================
       CALENDAR INDEX
    ======================================= */
  
    const calendarItems =
      useMemo(
        () =>
          buildCalendarIndex(
            gardenData,
          ),
        [
          gardenData,
        ],
      )
  
  
    const filteredCalendarItems =
      useMemo(
        () =>
          calendarItems.filter(
            item =>
              selectedFilters.includes(
                item.timeType,
              ),
          ),
        [
          calendarItems,
          selectedFilters,
        ],
      )
  
  
    const searchResults =
      useMemo(
        () => {
          if (
            !cleanedSearchQuery
          ) {
            return []
          }
  
  
          return searchCalendarItems(
            filteredCalendarItems,
            cleanedSearchQuery,
          )
        },
        [
          filteredCalendarItems,
          cleanedSearchQuery,
        ],
      )
  
  
    const monthDates =
      useMemo(
        () =>
          getMonthCalendarDates(
            visibleMonth,
          ),
        [
          visibleMonth,
        ],
      )
  
  
    const selectedDayItems =
      useMemo(
        () =>
          getCalendarItemsForDate(
            filteredCalendarItems,
            selectedDate,
          ),
        [
          filteredCalendarItems,
          selectedDate,
        ],
      )
  
  
    /* =======================================
       DAY STORY GROUPS
    ======================================= */
  
    const dayStoryGroups =
      useMemo<
        DayStoryGroup[]
      >(
        () => {
          const recordedItems =
            selectedDayItems.filter(
              item =>
                item.timeType ===
                  'recorded',
            )
  
  
          const expectedItems =
            selectedDayItems.filter(
              item =>
                item.timeType ===
                  'expected',
            )
  
  
          const plannedActiveItems =
            selectedDayItems.filter(
              item =>
                item.timeType ===
                  'planned' &&
                (
                  item.sourceType !==
                    'plan' ||
                  item.planStatus ===
                    'planned' ||
                  !item.planStatus
                ),
            )
  
  
          const plannedRecordedItems =
            selectedDayItems.filter(
              item =>
                item.timeType ===
                  'planned' &&
                item.sourceType ===
                  'plan' &&
                item.planRole !==
                  'possibility' &&
                item.planStatus ===
                  'recorded',
            )
  
  
          const plannedNotDoneItems =
            selectedDayItems.filter(
              item =>
                item.timeType ===
                  'planned' &&
                item.sourceType ===
                  'plan' &&
                item.planRole !==
                  'possibility' &&
                item.planStatus ===
                  'not-done',
            )
  
  
          const groups:
            DayStoryGroup[] = [
              {
                id:
                  'recorded',
  
                timeType:
                  'recorded',
  
                label:
                  'Recorded',
  
                heading:
                  'What happened',
  
                items:
                  recordedItems,
              },
  
              {
                id:
                  'expected',
  
                timeType:
                  'expected',
  
                label:
                  'Expected',
  
                heading:
                  'What may be ready',
  
                items:
                  expectedItems,
              },
  
              {
                id:
                  'planned-active',
  
                timeType:
                  'planned',
  
                label:
                  'Still planned',
  
                heading:
                  'What is ahead',
  
                items:
                  plannedActiveItems,
              },
  
              {
                id:
                  'planned-recorded',
  
                timeType:
                  'planned',
  
                label:
                  'Recorded from a Plan',
  
                heading:
                  'What you intended',
  
                items:
                  plannedRecordedItems,
              },
  
              {
                id:
                  'planned-not-done',
  
                timeType:
                  'planned',
  
                label:
                  'Decided not to',
  
                heading:
                  'Plans left behind',
  
                items:
                  plannedNotDoneItems,
              },
            ]
  
  
          return groups.filter(
            group =>
              group.items.length >
              0,
          )
        },
        [
          selectedDayItems,
        ],
      )
  
  
    /* =======================================
       RECORD LOOKUPS
    ======================================= */
  
    function findPlant(
      plantId:
        string | undefined,
    ) {
      if (
        !plantId
      ) {
        return undefined
      }
  
  
      return gardenData.plantStories.find(
        plant =>
          plant.id ===
          plantId,
      )
    }
  
  
    function findPlan(
      planId:
        string | undefined,
    ) {
      if (
        !planId
      ) {
        return undefined
      }
  
  
      return (
        gardenData.plans ??
        []
      ).find(
        plan =>
          plan.id ===
          planId,
      )
    }
  
  
    function findJournalEntry(
      eventId: string,
    ) {
      return gardenData.events.find(
        event =>
          event.id ===
          eventId,
      )
    }
  
  
    function findHarvest(
      harvestId: string,
    ) {
      return gardenData.harvests.find(
        harvest =>
          harvest.id ===
          harvestId,
      )
    }
  
  
    function findPurchase(
      purchaseId: string,
    ) {
      return (
        gardenData.purchases ??
        []
      ).find(
        purchase =>
          purchase.id ===
          purchaseId,
      )
    }
  
  
    /* =======================================
       MONTH NAVIGATION
    ======================================= */
  
    function moveMonth(
      amount: number,
    ) {
      const next = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + amount, 1)
      setVisibleMonth(next)
      setSelectedDate(toDateString(next))
      setArchiveNote(undefined)
    }

    function saveHistoricalEstimates(days: HistoricalWeatherDay[], statusDate: string) {
      const previous = gardenData.weatherReadings ?? []
      let message: string
      try {
        const next = addHistoricalWeather(previous, days)
        const count = next.length - previous.length
        if (count) onSaveWeatherReadings(next)
        message = count ? `Saved ${count} historical ${count === 1 ? 'estimate' : 'estimates'} to Garden Weather.`
          : 'These historical estimates are already saved.'
      } catch {
        message = 'These estimates could not be saved.'
      }
      setArchiveNote({ date: statusDate, message })
    }
  
  
    function goToToday() {
      setVisibleMonth(
        new Date(
          today.getFullYear(),
          today.getMonth(),
          1,
        ),
      )
  
      setSelectedDate(
        todayDate,
      )
    }
  
  
    /* =======================================
       ITEM RELATIONSHIPS
    ======================================= */
  
    function getPlantIdsForItem(
      item: CalendarItem,
    ): string[] {
      const ids =
        new Set<string>(
          item.plantStoryIds ??
            [],
        )
  
  
      if (
        item.sourceType ===
          'plant-story' ||
        item.sourceType ===
          'plant-photo'
      ) {
        ids.add(
          item.sourceId,
        )
      }
  
  
      if (
        item.sourceType ===
        'journal'
      ) {
        const event =
          findJournalEntry(
            item.sourceId,
          )
  
  
        event?.plantStoryIds.forEach(
          plantId =>
            ids.add(
              plantId,
            ),
        )
      }
  
  
      if (
        item.sourceType ===
        'harvest'
      ) {
        const harvest =
          findHarvest(
            item.sourceId,
          )
  
  
        harvest
          ?.plantStoryIds
          .forEach(
            plantId =>
              ids.add(
                plantId,
              ),
          )
      }
  
  
      return [
        ...ids,
      ]
    }
  
  
    function getPlantsForItem(
      item: CalendarItem,
    ) {
      return getPlantIdsForItem(
        item,
      )
        .map(
          findPlant,
        )
        .filter(
          (
            plant,
          ): plant is PlantStory =>
            Boolean(
              plant,
            ),
        )
    }
  
  
    function getResultPlantsForItem(
      item: CalendarItem,
    ) {
      return (
        item.resultPlantStoryIds ??
        []
      )
        .map(
          findPlant,
        )
        .filter(
          (
            plant,
          ): plant is PlantStory =>
            Boolean(
              plant,
            ),
        )
    }
  
  
    function getPlaceIdsForItem(
      item: CalendarItem,
    ): string[] {
      const ids =
        new Set<string>(
          item.growingPlaceIds ??
            [],
        )
  
  
      if (
        item.sourceType ===
        'journal'
      ) {
        const event =
          findJournalEntry(
            item.sourceId,
          )
  
  
        event?.growingPlaceIds?.forEach(
          placeId =>
            ids.add(
              placeId,
            ),
        )
      }
  
  
      if (
        item.sourceType ===
          'plant-story' ||
        item.sourceType ===
          'plant-photo'
      ) {
        const plant =
          findPlant(
            item.sourceId,
          )
  
  
        if (
          plant
            ?.currentGrowingPlaceId
        ) {
          ids.add(
            plant.currentGrowingPlaceId,
          )
        }
      }
  
  
      return [
        ...ids,
      ]
    }
  
  
    function getPlacesForItem(
      item: CalendarItem,
    ) {
      return getPlaceIdsForItem(
        item,
      )
        .map(
          placeId =>
            gardenData.growingPlaces.find(
              place =>
                place.id ===
                placeId,
            ),
        )
        .filter(
          (
            place,
          ): place is GardenData['growingPlaces'][number] =>
            Boolean(
              place,
            ),
        )
    }
  
  
    function getSetupIdsForItem(
      item: CalendarItem,
    ): string[] {
      const ids =
        new Set<string>(
          item.growingSetupIds ??
            [],
        )
  
  
      if (
        item.sourceType ===
          'plant-story' ||
        item.sourceType ===
          'plant-photo'
      ) {
        const plant =
          findPlant(
            item.sourceId,
          )
  
  
        if (
          plant
            ?.currentGrowingSetupId
        ) {
          ids.add(
            plant.currentGrowingSetupId,
          )
        }
      }
  
  
      return [
        ...ids,
      ]
    }
  
  
    function getRecipesForItem(
      item: CalendarItem,
    ) {
      return getSetupIdsForItem(
        item,
      )
        .map(
          setupId =>
            (
              gardenData.growingSetups ??
              []
            ).find(
              setup =>
                setup.id ===
                setupId,
            ),
        )
        .filter(
          (
            setup,
          ): setup is NonNullable<
            GardenData['growingSetups']
          >[number] =>
            Boolean(
              setup,
            ),
        )
    }
  
  
    /* =======================================
       CARD CONTEXT
    ======================================= */
  
    function getItemContext(
      item: CalendarItem,
    ): string {
      if (
        item.contextLabel?.trim()
      ) {
        return item.contextLabel.trim()
      }
  
  
      if (
        item.sourceType ===
        'journal'
      ) {
        const event =
          findJournalEntry(
            item.sourceId,
          )
  
  
        return (
          event
            ? getEventTypeLabel(
                event,
              )
            : undefined
        ) ??
        'Garden Journal'
      }
  
  
      if (
        item.sourceType ===
        'harvest'
      ) {
        const harvest =
          findHarvest(
            item.sourceId,
          )
  
  
        return (
          harvest
            ? getHarvestContext(
                harvest,
              )
            : undefined
        ) ??
        'Harvest'
      }
  
  
      if (
        item.sourceType ===
        'purchase'
      ) {
        const purchase =
          findPurchase(
            item.sourceId,
          )
  
  
        return purchase
          ? getPurchaseContext(
              purchase,
            )
          : 'Purchase'
      }
  
  
      return getSourceLabel(
        item,
      )
    }
  
  
    function getItemDescription(
      item: CalendarItem,
    ): string | undefined {
      if (
        item.description?.trim()
      ) {
        return item.description.trim()
      }
  
  
      if (
        item.sourceType ===
        'journal'
      ) {
        return findJournalEntry(
          item.sourceId,
        )?.notes
      }
  
  
      if (
        item.sourceType ===
        'harvest'
      ) {
        return findHarvest(
          item.sourceId,
        )?.notes
      }
  
  
      if (
        item.sourceType ===
        'purchase'
      ) {
        return findPurchase(
          item.sourceId,
        )?.notes
      }
  
  
      return undefined
    }
  
  
    /* =======================================
       OPEN SOURCE
    ======================================= */
  
    function canOpenItem(
        item: CalendarItem,
      ): boolean {
        if (
          item.sourceType ===
          'purchase'
        ) {
          return true
        }
      
      
        if (
          item.sourceType ===
          'plan'
        ) {
        return (
          item.planRole !==
          'possibility'
        )
      }
  
  
      return Boolean(
        item.canOpenSource,
      )
    }
  
  
    function openCalendarSource(
      item: CalendarItem,
    ) {
      switch (
        item.sourceType
      ) {
        case 'plant-story':
        case 'plant-photo':
          onOpenPlant(
            item.sourceId,
          )
          return
  
  
        case 'journal':
          onOpenJournalEntry(
            item.sourceId,
          )
          return
  
  
        case 'harvest':
          onOpenHarvest(
            item.sourceId,
          )
          return

          case 'purchase':
            onOpenPurchase(
              item.sourceId,
            )
            return
  
  
        case 'growing-history': {
          const firstPlantId =
            item.plantStoryIds?.[0]
  
  
          if (
            firstPlantId
          ) {
            onOpenPlant(
              firstPlantId,
            )
          }
  
          return
        }
  
  
        case 'plan': {
          if (
            item.planRole ===
            'possibility'
          ) {
            return
          }
  
  
          const plan =
            findPlan(
              item.sourceId,
            )
  
  
          if (
            plan
          ) {
            openExistingPlan(
              plan,
            )
          }
  
          return
        }
  
  
        default:
          return
      }
    }
  
  
    function handleCardKeyDown(
      event:
        KeyboardEvent<HTMLElement>,
      item: CalendarItem,
    ) {
      if (
        event.key !==
          'Enter' &&
        event.key !==
          ' '
      ) {
        return
      }
  
  
      event.preventDefault()
  
  
      openCalendarSource(
        item,
      )
    }
  
  
    /* =======================================
       SEARCH RESULT NAVIGATION
    ======================================= */
  
    function jumpToCalendarItem(
      item: CalendarItem,
    ) {
      showCalendarDate(item.startDate)
    }

    function showCalendarDate(dateKey: string) {
      const date = fromDateString(dateKey)
      setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1))
      setSelectedDate(dateKey)
    }

    function viewHarvestReminder(dateKey: string) {
      showCalendarDate(dateKey)
      setSelectedFilters(current => current.includes('planned') ? current : [...current, 'planned'])
      dayStoryRef.current?.focus({ preventScroll: true })
      dayStoryRef.current?.scrollIntoView({ block: 'start' })
    }
  
  
    /* =======================================
       CALENDAR ITEM CARD
    ======================================= */
  
    function renderDayItems(items: CalendarItem[]) {
      const groups = new Map<string, CalendarItem[]>()
      for (const item of items) {
        const plants = [...new Set(item.plantStoryIds)].sort()
        const key = item.timeType === 'recorded' && plants.length
          ? JSON.stringify([item.startDate, plants])
          : item.id
        const group = groups.get(key) ?? []
        group.push(item)
        groups.set(key, group)
      }
      return Array.from(groups, ([key, group]) => group.length === 1
        ? renderCalendarItem(group[0])
        : <section key={key} className="sprig-calendar-story-card sprig-calendar-story-card--recorded sprig-calendar-linked-events"
            aria-label="Same-day events for the same Plant Stories">
            {group.map(renderCalendarItem)}
          </section>)
    }

    function renderCalendarItem(
      item: CalendarItem,
    ) {
      const linkedPlants =
        getPlantsForItem(
          item,
        )
  
  
      const resultPlants =
        getResultPlantsForItem(
          item,
        )
  
  
      const sourcePlan =
        item.sourceType ===
          'plan' &&
        item.planRole ===
          'intention'
          ? findPlan(
              item.sourceId,
            )
          : undefined
  
  
      const resultEvents =
        (
          sourcePlan?.results ??
          []
        )
          .filter(
            result =>
              result.recordType ===
              'garden-event',
          )
          .map(
            result =>
              findJournalEntry(
                result.recordId,
              ),
          )
          .filter(
            (
              event,
            ): event is GardenEvent =>
              Boolean(
                event,
              ),
          )
  
  
      const resultHarvests =
        (
          sourcePlan?.results ??
          []
        )
          .filter(
            result =>
              result.recordType ===
              'harvest',
          )
          .map(
            result =>
              findHarvest(
                result.recordId,
              ),
          )
          .filter(
            (
              harvest,
            ): harvest is HarvestRecord =>
              Boolean(
                harvest,
              ),
          )
  
  
      const resultPurchases =
        (
          sourcePlan?.results ??
          []
        )
          .filter(
            result =>
              result.recordType ===
              'purchase',
          )
          .map(
            result =>
              findPurchase(
                result.recordId,
              ),
          )
          .filter(
            (
              purchase,
            ): purchase is PurchaseRecord =>
              Boolean(
                purchase,
              ),
          )
  
  
      const linkedPlaces =
        getPlacesForItem(
          item,
        )
  
  
      const linkedRecipes =
        getRecipesForItem(
          item,
        )
  
  
      const context =
        getItemContext(
          item,
        )
  
  
      const description =
        getItemDescription(
          item,
        )
  
  
      const isOpenable =
        canOpenItem(
          item,
        )
  
  
      const isPlannedPossibility =
        item.sourceType ===
          'plan' &&
        item.planRole ===
          'possibility'
  
  
      return (
        <article
          key={
            item.id
          }
  
          className={`sprig-calendar-story-card sprig-calendar-story-card--${item.timeType}${
            isOpenable
              ? ' sprig-calendar-story-card--openable'
              : ''
          }`}
  
          role={
            isOpenable
              ? 'button'
              : undefined
          }
  
          tabIndex={
            isOpenable
              ? 0
              : undefined
          }
  
          onClick={
            isOpenable
              ? () =>
                  openCalendarSource(
                    item,
                  )
              : undefined
          }
  
          onKeyDown={
            isOpenable
              ? event =>
                  handleCardKeyDown(
                    event,
                    item,
                  )
              : undefined
          }
  
          aria-label={
            isOpenable
              ? `Open ${getSourceLabel(
                  item,
                )}: ${context}, ${item.title}`
              : undefined
          }
        >
          <div className="sprig-calendar-story-meta">
            <span>
              {getCalendarItemIcon(
                item,
              )}
            </span>
  
            <span>
              {getCalendarItemLifecycleLabel(
                item,
              )}
            </span>
  
            <span aria-hidden="true">
              ·
            </span>
  
            <span>
              {getSourceLabel(
                item,
              )}
            </span>
          </div>
  
  
          <p className="sprig-calendar-story-context">
            {context}
          </p>
  
  
          <h3 className="sprig-calendar-story-title">
            {item.title}
          </h3>
  
  
          {description && (
            <p className="sprig-calendar-story-description">
              {description}
            </p>
          )}
  
  
          {item.endDate &&
            item.endDate !==
              item.startDate && (
            <div className="sprig-calendar-window">
              <span className="sprig-calendar-window-label">
                {isPlannedPossibility
                  ? 'Possible harvest window'
                  : item.sourceType ===
                        'plan' &&
                      item.planRole ===
                        'intention'
                    ? 'Planned window'
                    : item.timeType ===
                        'expected'
                      ? 'Expected window'
                      : 'Recorded window'}
              </span>
  
              <span>
                {formatShortDate(
                  item.startDate,
                )}{' '}
                to{' '}
                {formatShortDate(
                  item.endDate,
                )}
              </span>
            </div>
          )}
  
  
          {(
            linkedPlants.length >
              0 ||
            linkedPlaces.length >
              0 ||
            linkedRecipes.length >
              0
          ) && (
            <div className="sprig-calendar-relationships">
  
              {linkedPlants.length >
                0 && (
                <div className="sprig-calendar-relationship-group">
                  <p className="sprig-calendar-relationship-label">
                    {linkedPlants.length ===
                    1
                      ? 'Plant Story'
                      : 'Plant Stories'}
                  </p>
  
                  <div className="sprig-calendar-chips">
                    {linkedPlants.map(
                      plant => (
                        <button
                          key={
                            plant.id
                          }
  
                          type="button"
  
                          className="sprig-calendar-chip"
  
                          onClick={event => {
                            event.stopPropagation()
  
                            onOpenPlant(
                              plant.id,
                            )
                          }}
                        >
                          🌱{' '}
                          {getPlantLabel(
                            plant,
                          )}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              )}
  
  
              {linkedPlaces.length >
                0 && (
                <div className="sprig-calendar-relationship-group">
                  <p className="sprig-calendar-relationship-label">
                    {linkedPlaces.length ===
                    1
                      ? 'Growing Place'
                      : 'Growing Places'}
                  </p>
  
                  <div className="sprig-calendar-chips">
                    {linkedPlaces.map(
                      place => (
                        <button
                          key={
                            place.id
                          }
  
                          type="button"
  
                          className="sprig-calendar-chip"
  
                          onClick={event => {
                            event.stopPropagation()
  
                            onOpenGrowingPlace(
                              place.id,
                            )
                          }}
                        >
                          🪴{' '}
                          {place.name}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              )}
  
  
              {linkedRecipes.length >
                0 && (
                <div className="sprig-calendar-relationship-group">
                  <p className="sprig-calendar-relationship-label">
                    {linkedRecipes.length ===
                    1
                      ? 'Growing Recipe'
                      : 'Growing Recipes'}
                  </p>
  
                  <div className="sprig-calendar-chips">
                    {linkedRecipes.map(
                      recipe => (
                        <button
                          key={
                            recipe.id
                          }
  
                          type="button"
  
                          className="sprig-calendar-chip"
  
                          onClick={event => {
                            event.stopPropagation()
  
                            onOpenGrowingRecipe(
                              recipe.id,
                            )
                          }}
                        >
                          🧺{' '}
                          {recipe.name}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
  
  
          {(
            resultPlants.length >
              0 ||
            resultEvents.length >
              0 ||
            resultHarvests.length >
              0 ||
            resultPurchases.length >
              0
          ) && (
            <div className="sprig-calendar-relationships">
              <div className="sprig-calendar-relationship-group">
                <p className="sprig-calendar-relationship-label">
                  Reality recorded
                </p>
  
                <div className="sprig-calendar-chips">
  
                  {resultPlants.map(
                    plant => (
                      <button
                        key={`plant-${plant.id}`}
  
                        type="button"
  
                        className="sprig-calendar-chip"
  
                        onClick={event => {
                          event.stopPropagation()
  
                          onOpenPlant(
                            plant.id,
                          )
                        }}
                      >
                        🌱{' '}
                        {getPlantLabel(
                          plant,
                        )}
                      </button>
                    ),
                  )}
  
  
                  {resultEvents.map(
                    resultEvent => (
                      <button
                        key={`event-${resultEvent.id}`}
  
                        type="button"
  
                        className="sprig-calendar-chip"
  
                        onClick={event => {
                          event.stopPropagation()
  
                          onOpenJournalEntry(
                            resultEvent.id,
                          )
                        }}
                      >
                        📖{' '}
                        {resultEvent.title}
                      </button>
                    ),
                  )}
  
  
                  {resultHarvests.map(
                    resultHarvest => (
                      <button
                        key={`harvest-${resultHarvest.id}`}
  
                        type="button"
  
                        className="sprig-calendar-chip"
  
                        onClick={event => {
                          event.stopPropagation()
  
                          onOpenHarvest(
                            resultHarvest.id,
                          )
                        }}
                      >
                        🧺 Harvest
                      </button>
                    ),
                  )}
  
  
  {resultPurchases.map(
  resultPurchase => (
    <button
      key={`purchase-${resultPurchase.id}`}

      type="button"

      className="sprig-calendar-chip"

      onClick={event => {
        event.stopPropagation()

        onOpenPurchase(
          resultPurchase.id,
        )
      }}
    >
      🛒{' '}
      {getPurchaseContext(
        resultPurchase,
      ) ||
        'Purchase recorded'}
    </button>
  ),
)}
  
                </div>
              </div>
            </div>
          )}
  
  
          {isOpenable && (
            <p className="form-whisper">
              {item.sourceType ===
              'plan'
                ? 'Open this Garden Plan'
                : 'Open the original record'}
            </p>
          )}
        </article>
      )
    }
      /* =======================================
     PAGE
  ======================================= */

  return (
    <FunctionPageTemplate
      activePage="calendar"
      onNavigate={onNavigate}
      pageId="sprig-calendar-top"
      className="garden-category-page sprig-calendar-page"
      journeyBackLabel={guideParams.get('from') === 'map' ? 'Back to Garden Map' : 'Garden Gate'}
      onJourneyBack={() => {
        if (guideParams.get('from') === 'map') {
          const place = guideParams.get('place')
          window.location.hash = place ? gardenMapHash + '?' + new URLSearchParams({ place }) : gardenMapHash
          onNavigate('growing-places')
        } else onNavigate('gate')
      }}
      navigationAriaLabel="Calendar navigation"
      eyebrow="Your garden through time"
      title="Calendar"
      intro={
        <>
          See what happened, what is happening now, and what may be waiting further along the path.
        </>
      }
      headerActions={<>
        <button
          type="button"
          className="sprig-calendar-today-button"
          onClick={() =>
            openPlanComposer(
              selectedDate,
            )
          }
        >
          + Add a plan
        </button>
        <button type="button" className="secondary-button" onClick={() => openWateringCheck(selectedDate)}>
          Plan a watering check
        </button>
      </>}
    >


        <div id="sprig-field-views" className="field-actions" role="group" aria-label="Calendar view">
          {([['calendar', 'Calendar'], ['sow', 'When to Sow'], ['care', 'Planting & Soil Care'], ['week', 'Weekly Spread']] as const).map(([view, label]) => (
            <button type="button" key={view} className="field-button" aria-pressed={fieldView === view} onClick={() => setFieldView(view)}>{label}</button>
          ))}
          <button type="button" className="field-button" onClick={() => {
            setFieldView('calendar')
            requestAnimationFrame(() => {
              calculatorSectionRef.current?.scrollIntoView({ block: 'start' })
              calculatorSectionRef.current?.focus({ preventScroll: true })
            })
          }}>Calculator</button>
        </div>
        {fieldView === 'care' && <PlantingSoilCare key={guideRequest} garden={gardenData} onTrial={onPlantingTrial}
          initialPlaceId={guideParams.get('place') ?? ''} onOpenGuide={(placeId, topic, next) => {
            const params = new URLSearchParams()
            if (placeId) params.set('place', placeId)
            if (topic) params.set('topic', topic)
            if (next) params.set('next', 'yes')
            setGuideRequest(params.toString())
            setFieldView('sow')
          }} />}
        {fieldView === 'sow' && <SowingGuide key={guideRequest} initialQuery={guideParams.get('plant') ?? ''}
          initialPlaceId={guideParams.get('place') ?? ''} initialStoryId={guideParams.get('story') ?? ''}
          initialOnlyNow={guideParams.get('from') === 'map' || guideParams.get('from') === 'dashboard'} initialFollowing={guideParams.get('next') === 'yes'} initialTopic={guideParams.get('topic') ?? undefined}
          garden={gardenData} forecast={outlook.forecast}
          onCheckForecast={outlook.available ? outlook.request : undefined}
          forecastStatus={outlook.loading ? 'Checking…' : outlook.failed ? 'Forecast unavailable.' : undefined}
          onSavePlans={onAddPlans} onSavePlace={onSavePlace} onOpenPlant={onOpenPlant} onPlantingTrial={onPlantingTrial} onExplore={onExplorePlanting} />}
        {fieldView === 'week' && <GardenWeek day={selectedDate} garden={gardenData} items={calendarItems} onSelectDay={showCalendarDate}
          onOpenPlan={openExistingPlan} onOpenEvent={onOpenJournalEntry} onOpenHarvest={onOpenHarvest}
          onOpenPlant={onOpenPlant} onOpenPurchase={onOpenPurchase} />}

        <div hidden={fieldView !== 'calendar'}>
        {/* =======================================
            CONTROLS
        ======================================= */}

        <section className="sprig-calendar-controls">

          {/* SEARCH */}

          <div className="sprig-calendar-search">
            <label
              htmlFor="sprig-calendar-search"
              className="section-label"
            >
              Find something in time
            </label>

            <div className="sprig-calendar-search-row">
              <input
                id="sprig-calendar-search"

                type="search"

                value={
                  searchQuery
                }

                onChange={
                  event =>
                    setSearchQuery(
                      event.target.value,
                    )
                }

                placeholder="Search plants, journal notes, harvests, places, plans…"

                className="sprig-calendar-search-input"
              />


              {searchQuery && (
                <button
                  type="button"

                  className="sprig-calendar-clear-search"

                  onClick={() =>
                    setSearchQuery(
                      '',
                    )
                  }
                >
                  Clear
                </button>
              )}
            </div>
          </div>


          {/* FILTERS */}

          <div className="sprig-calendar-filter-panel">
            <div>
              <p className="section-label">
                Show me
              </p>

              <p className="sprig-calendar-filter-intro">
                Choose which layers of garden time you want to see.
              </p>
            </div>


            <div className="sprig-calendar-filter-buttons">
              <button
                type="button"

                className={`sprig-calendar-filter-button sprig-calendar-filter-button--all${
                  isShowingEverything
                    ? ' sprig-calendar-filter-button--selected'
                    : ''
                }`}

                aria-pressed={
                  isShowingEverything
                }

                onClick={
                  showEverything
                }
              >
                Everything
              </button>


              {CALENDAR_FILTERS.map(
                filter => {
                  const isSelected =
                    selectedFilters.includes(
                      filter.id,
                    )


                  return (
                    <button
                      key={
                        filter.id
                      }

                      type="button"

                      className={`sprig-calendar-filter-button${
                        isSelected
                          ? ' sprig-calendar-filter-button--selected'
                          : ''
                      }`}

                      aria-pressed={
                        isSelected
                      }

                      onClick={() =>
                        toggleFilter(
                          filter.id,
                        )
                      }
                    >
                      <span aria-hidden="true">
                        {filter.icon}
                      </span>

                      {filter.label}
                    </button>
                  )
                },
              )}
            </div>


            <p className="sprig-calendar-filter-status">
              {selectedFilters.length} of 3 layers showing.
            </p>
          </div>
        </section>


        {/* =======================================
            SEARCH RESULTS
        ======================================= */}

        {cleanedSearchQuery && (
          <section className="sprig-calendar-search-results">
            <div className="sprig-calendar-section-heading">
              <div>
                <p className="section-label">
                  Calendar search
                </p>

                <h2>
                  {searchResults.length ===
                  0
                    ? 'Nothing found'
                    : `${searchResults.length} ${
                        searchResults.length ===
                        1
                          ? 'moment'
                          : 'moments'
                      } found`}
                </h2>
              </div>
            </div>


            {searchResults.length ===
            0 ? (
              <div className="sprig-calendar-empty-card">
                <p>
                  Sprig could not find anything matching “{cleanedSearchQuery}” in the Calendar layers currently showing.
                </p>
              </div>
            ) : (
              <div className="sprig-calendar-search-list">
                {searchResults.map(
                  item => (
                    <button
                      key={
                        item.id
                      }

                      type="button"

                      className="sprig-calendar-search-result"

                      onClick={() => {
                        jumpToCalendarItem(
                          item,
                        )

                        setSearchQuery(
                          '',
                        )
                      }}
                    >
                      <span className="sprig-calendar-search-result-date">
                        {formatShortDate(
                          item.startDate,
                        )}
                      </span>

                      <span className="sprig-calendar-search-result-body">
                        <strong>
                          {getItemContext(
                            item,
                          )}
                        </strong>

                        <span>
                          {item.title}
                        </span>
                      </span>

                      <span
                        className="sprig-calendar-search-result-arrow"
                        aria-hidden="true"
                      >
                        →
                      </span>
                    </button>
                  ),
                )}
              </div>
            )}
          </section>
        )}


        {/* =======================================
            MONTH
        ======================================= */}

        <section className="sprig-calendar-month-section">

          <div className="sprig-calendar-month-heading">
            <button
              type="button"

              className="sprig-calendar-month-button"

              onClick={() =>
                moveMonth(
                  -1,
                )
              }

              aria-label="Previous month"
            >
              ‹
            </button>


            <div>
              <p className="section-label">
                Calendar
              </p>

              <h2>
                {formatMonthHeading(
                  visibleMonth,
                )}
              </h2>
            </div>


            <button
              type="button"

              className="sprig-calendar-month-button"

              onClick={() =>
                moveMonth(
                  1,
                )
              }

              aria-label="Next month"
            >
              ›
            </button>
          </div>


          <div className="sprig-calendar-today-row">
            <button
              type="button"

              className="sprig-calendar-today-button"

              onClick={
                goToToday
              }
            >
              Today
            </button>
          </div>


          <WeatherDateContext date={selectedDate} readings={selectedWeather}
            places={gardenData.growingPlaces} outlook={outlook} onOpenReading={onOpenWeatherReading}
            historical={previewEstimate}
            onOpenWeather={() => onNavigate('weather')}>
            <div className="garden-weather-actions garden-weather-context-actions">
              {showDayLookup && <HistoricalWeatherAction archive={dayArchive} buttonClassName="secondary-button"
                label="Look up historical weather for this day" emptyMessage="No historical estimate is available for this day yet."
                onSetLocation={() => onNavigate('weather')} />}
              {previewEstimate && <button type="button" className="secondary-button"
                onClick={() => saveHistoricalEstimates([previewEstimate], selectedDate)}>Save this day’s estimate</button>}
              {(monthArchive.hasLocation || !showDayLookup) && <HistoricalWeatherAction archive={monthArchive}
                label="Look up historical weather for this month" onSetLocation={() => onNavigate('weather')} />}
              {Boolean(monthArchive.days?.length) && <button type="button" className="text-button"
                onClick={() => saveHistoricalEstimates(monthArchive.days ?? [], monthStart)}>Save this month’s estimates</button>}
            </div>
            {(archiveNote?.date === selectedDate || archiveNote?.date === monthStart) &&
              <p role="status">{archiveNote.message}</p>}
          </WeatherDateContext>

          {/* WEEKDAYS */}

          <div className="sprig-calendar-weekdays">
            {[
              'Mon',
              'Tue',
              'Wed',
              'Thu',
              'Fri',
              'Sat',
              'Sun',
            ].map(
              day => (
                <div
                  key={
                    day
                  }
                >
                  {day}
                </div>
              ),
            )}
          </div>


          {/* MONTH GRID */}

          <div className="sprig-calendar-grid">
            {monthDates.map(
              date => {
                const dateString =
                  toDateString(
                    date,
                  )


                const readings = weatherByDate.get(dateString) ?? []
                const firstReading = readings.find(reading => !reading.historicalEstimate && !reading.growingPlaceId)
                  ?? readings.find(reading => !reading.historicalEstimate) ?? readings[0]
                const saved = firstReading && effectiveWeatherMeasurements(firstReading)
                const forecast = dateString >= todayDate ? outlook.forecast?.days.find(day => day.date === dateString) : undefined
                const historical = historicalByDate.get(dateString)

                const dateItems =
                  getCalendarItemsForDate(
                    filteredCalendarItems,
                    dateString,
                  )


                const isCurrentMonth =
                  date.getMonth() ===
                    visibleMonth.getMonth() &&
                  date.getFullYear() ===
                    visibleMonth.getFullYear()


                const isToday =
                  dateString ===
                  todayDate


                const isSelected =
                  dateString ===
                  selectedDate


                const hasRecorded =
                  dateItems.some(
                    item =>
                      item.timeType ===
                      'recorded',
                  )


                const hasExpected =
                  dateItems.some(
                    item =>
                      item.timeType ===
                      'expected',
                  )


                const hasPlanned =
                  dateItems.some(
                    item =>
                      item.timeType ===
                      'planned',
                  )


                const classNames = [
                  'sprig-calendar-day',

                  !isCurrentMonth
                    ? 'sprig-calendar-day--outside'
                    : '',

                  isToday
                    ? 'sprig-calendar-day--today'
                    : '',

                  isSelected
                    ? 'sprig-calendar-day--selected'
                    : '',
                ]
                  .filter(
                    Boolean,
                  )
                  .join(
                    ' ',
                  )


                return (
                  <button
                    key={
                      dateString
                    }

                    type="button"

                    className={
                      classNames
                    }

                    onClick={() =>
                      setSelectedDate(
                        dateString,
                      )
                    }

                    aria-description={[readings.length ? 'Saved weather available' : '', forecast ? 'Local forecast available' : '',
                      historical ? 'Historical weather estimate available' : '']
                      .filter(Boolean).join('. ') || undefined}
                    aria-label={`${formatFullDate(
                      dateString,
                    )}${
                      dateItems.length >
                      0
                        ? `, ${dateItems.length} calendar ${
                            dateItems.length ===
                            1
                              ? 'item'
                              : 'items'
                          }`
                        : ''
                    }`}
                  >
                    <strong>
                      {date.getDate()}
                    </strong>
                    {(saved || forecast || historical) && <div className="sprig-calendar-day-weather" aria-hidden="true">
                      {saved && <span>{firstReading.historicalEstimate ? 'Estimate' : 'Saved'}
                        {saved.rainfallMm !== undefined && <span className="sprig-calendar-weather-value"> · {saved.rainfallMm} mm</span>}</span>}
                      {forecast && <span>Forecast{forecast.max !== undefined && <span className="sprig-calendar-weather-value"> · {Math.round(forecast.max)}°</span>}</span>}
                      {!saved && historical && <span>Estimate{historical.rainfallMm !== undefined && <span className="sprig-calendar-weather-value"> · {historical.rainfallMm} mm</span>}</span>}
                    </div>}


                    <div
                      className="sprig-calendar-day-indicators"
                      aria-hidden="true"
                    >
                      {hasRecorded && (
                        <span>
                          ●
                        </span>
                      )}

                      {hasExpected && (
                        <span>
                          ○
                        </span>
                      )}

                      {hasPlanned && (
                        <span>
                          ◇
                        </span>
                      )}
                    </div>
                  </button>
                )
              },
            )}
          </div>
        </section>


        {/* =======================================
            DAY STORY
        ======================================= */}

        <section className="sprig-calendar-day-story" ref={dayStoryRef} tabIndex={-1}>
          <div className="sprig-calendar-section-heading">
            <div>
              <p className="section-label">
                The garden on this day
              </p>

              <h2>
                {formatFullDate(
                  selectedDate,
                )}
              </h2>
            </div>


            <button
              type="button"

              className="sprig-calendar-today-button"

              onClick={() =>
                openPlanComposer(
                  selectedDate,
                )
              }
            >
              + Plan this day
            </button>
          </div>


          {selectedDayItems.length ===
          0 ? (
            <div className="sprig-calendar-empty-card">
              <p className="section-label">
                A quiet page
              </p>

              <h3>
                No garden activity for this day
              </h3>

              <p>
                Sprig does not currently know of any garden moments on this date within the Calendar layers you have chosen.
              </p>
            </div>
          ) : (
            <div className="sprig-calendar-day-groups">
              {dayStoryGroups.map(
                group => (
                  <section
                    key={
                      group.id
                    }

                    className={`sprig-calendar-day-group sprig-calendar-day-group--${group.timeType} sprig-calendar-day-group--${group.id}`}
                  >
                    <div className="sprig-calendar-day-group-heading">
                      <span
                        className={`sprig-calendar-group-mark sprig-calendar-group-mark--${group.timeType}`}
                        aria-hidden="true"
                      >
                        {group.timeType ===
                        'recorded'
                          ? '●'
                          : group.timeType ===
                              'expected'
                            ? '○'
                            : '◇'}
                      </span>


                      <div>
                        <p className="section-label">
                          {group.label}
                        </p>

                        <h3>
                          {group.heading}
                        </h3>
                      </div>
                    </div>


                    <div className="sprig-calendar-day-group-items">
                      {renderDayItems(group.items)}
                    </div>
                  </section>
                ),
              )}
            </div>
          )}
        </section>


{/* =======================================
            {/* =======================================
            WHAT IF?
        ======================================= */}

<section
          ref={
            calculatorSectionRef
          }

          id="sprig-sowing-harvest-calculator"
          tabIndex={-1}

          className="
            sprig-calendar-tool-section
            sprig-calendar-tool-section--calculator
          "
        >
          <div className="sprig-calendar-tool-heading">
            <div>
            <div>
  <p className="section-label">
    What if?
  </p>
</div>
            </div>

            <span
              className="sprig-calendar-tool-icon"
              aria-hidden="true"
            >
              🧮
            </span>
          </div>


          <GardenTimingCalculator
            cropLookup
            onAddPlan={onAddPlan}
            onViewReminderDate={viewHarvestReminder}
            referenceType="sown"

            referenceDate={
              calculatorReferenceDate
            }

            onReferenceDateChange={
              setCalculatorReferenceDate
            }

            targetDate={
              calculatorTargetDate
            }

            onTargetDateChange={
              setCalculatorTargetDate
            }

            daysMin={
              calculatorDaysMin
            }

            daysMax={
              calculatorDaysMax
            }

            onTimingChange={(
              daysMin,
              daysMax,
            ) => {
              setCalculatorDaysMin(
                daysMin,
              )

              setCalculatorDaysMax(
                daysMax,
              )
            }}

            allowDirectionSwitch={
              true
            }

            direction={
              calculatorDirection
            }

            onDirectionChange={
              setCalculatorDirection
            }

            showDateInputs={
              true
            }

            title="Do the garden maths"

            intro="Try a date and growing time without creating a Plant Story or a Plan."
          />
        </section>


        {/* =======================================
            PLANNING
        ======================================= */}

        <section
          className="
            sprig-calendar-tool-section
            sprig-calendar-tool-section--planning
          "
        >
          <div className="sprig-calendar-tool-heading">
            <div>
              <p className="section-label">
                Planning
              </p>

              <h3>
                Looking further ahead
              </h3>

              <p>
                Save something you intend to do without
                turning it into garden history before it
                actually happens.
              </p>
            </div>

            <span
              className="sprig-calendar-tool-icon"
              aria-hidden="true"
            >
              📅
            </span>
          </div>


          <button
            type="button"

            className="
              sprig-calendar-today-button
              sprig-calendar-tool-action
            "

            onClick={() =>
              openPlanComposer(
                selectedDate,
              )
            }
          >
            + Add a plan
          </button>
        </section>


        {/* =======================================
            PLAN COMPOSER
        ======================================= */}

        </div>
        {isPlanComposerOpen && (
          <div
            className="form-backdrop"

            role="presentation"

            onMouseDown={
              event => {
                if (
                  event.target ===
                  event.currentTarget
                ) {
                  closePlanComposer()
                }
              }
            }
          >
            <FormTemplate ariaLabelledBy="sprig-calendar-plan-title" onClose={closePlanComposer} className="garden-plan-form">
              {/* =================================
                  HEADING
              ================================= */}

              <div className="sprig-calendar-plan-sheet-heading">
                <div>
                  <p className="section-label">
                    Garden Plan
                  </p>

                  <h2 id="sprig-calendar-plan-title" className="notebook-page-title">
                    {isEditingPlan
                      ? generatedPlanTitle ||
                        editingPlan?.title ||
                        'Review this plan'
                      : wateringCheck ? 'Plan a watering check' : 'Add something ahead'}
                  </h2>

                  <p>
                    {wateringCheck
                      ? 'Check the soil near the roots before deciding whether to water. This is a one-time reminder in Garden of Mine, not a phone notification.'
                      : isEditingPlan
                      ? 'This is the original intention behind the Calendar possibilities Sprig shows from it. Changing the Plan does not rewrite garden history.'
                      : 'Plan what you would like to do. Nothing here becomes garden history until it actually happens.'}
                  </p>
                </div>


                <button
                    data-dialog-initial-focus
                    type="button"

                    className="close-button"

                    onClick={
                        closePlanComposer
                    }

                    aria-label="Close Garden Plan"
                    >
                    <span
                        aria-hidden="true"
                    >
                        ×
                    </span>

                    <span>
                        Close
                    </span>
                    </button>
              </div>


              {/* =================================
                  STATUS + REALITY
              ================================= */}

              {editingPlan && gardenData.compost?.batches.some(batch => editingPlan.id === 'compost-' + batch.id) &&
                <button className="secondary-button" type="button" onClick={() => onOpenCompostBatch?.(editingPlan.id.slice('compost-'.length))}>
                  Open compost batch
                </button>}

              {editingPlan && (
                <div className="sprig-calendar-empty-card">
                  <p className="section-label">
                    Plan status
                  </p>

                  <h3>
                    {getPlanStatusLabel(
                      editingPlan.status,
                    )}
                  </h3>

                  <p>
                    {getPlanStatusDescription(
                      editingPlan.status,
                    )}
                  </p>


                  {editingPlan.scheduleHistory &&
                    editingPlan.scheduleHistory.length >
                      0 && (
                    <>
                      <p className="section-label">
                        Plan journey
                      </p>

                      <div className="sprig-calendar-relationships">
                        {editingPlan.scheduleHistory.map(
                          (
                            change,
                            index,
                          ) => (
                            <div
                              key={`${change.changedAt}-${index}`}

                              className="sprig-calendar-window"
                            >
                              <span className="sprig-calendar-window-label">
                                Rescheduled
                              </span>

                              <span>
                                {formatShortDate(
                                  change.fromDate,
                                )}

                                {change.fromEndDate &&
                                  change.fromEndDate !==
                                    change.fromDate && (
                                  <>
                                    {' '}to{' '}
                                    {formatShortDate(
                                      change.fromEndDate,
                                    )}
                                  </>
                                )}

                                {' '}→{' '}

                                {formatShortDate(
                                  change.toDate,
                                )}

                                {change.toEndDate &&
                                  change.toEndDate !==
                                    change.toDate && (
                                  <>
                                    {' '}to{' '}
                                    {formatShortDate(
                                      change.toEndDate,
                                    )}
                                  </>
                                )}
                              </span>
                            </div>
                          ),
                        )}
                      </div>
                    </>
                  )}


                  {editingPlan.results &&
                    editingPlan.results.length >
                      0 && (
                    <>
                      <p className="section-label">
                        Reality recorded
                      </p>


                      <div className="sprig-calendar-relationships">
                        {editingPlan.results.map(
                          result => {

                            if (
                              result.recordType ===
                              'plant-story'
                            ) {
                              const resultPlant =
                                findPlant(
                                  result.recordId,
                                )


                              if (
                                !resultPlant
                              ) {
                                return null
                              }


                              return (
                                <button
                                  key={`${result.recordType}-${result.recordId}`}

                                  type="button"

                                  className="sprig-calendar-chip"

                                  onClick={() => {
                                    closePlanComposer()

                                    onOpenPlant(
                                      resultPlant.id,
                                    )
                                  }}
                                >
                                  🌱 Open{' '}
                                  {getPlantLabel(
                                    resultPlant,
                                  )}
                                </button>
                              )
                            }


                            if (
                              result.recordType ===
                              'garden-event'
                            ) {
                              const resultEvent =
                                findJournalEntry(
                                  result.recordId,
                                )


                              if (
                                !resultEvent
                              ) {
                                return null
                              }


                              return (
                                <button
                                  key={`${result.recordType}-${result.recordId}`}

                                  type="button"

                                  className="sprig-calendar-chip"

                                  onClick={() => {
                                    closePlanComposer()

                                    onOpenJournalEntry(
                                      resultEvent.id,
                                    )
                                  }}
                                >
                                  📖 Open{' '}
                                  {resultEvent.title}
                                </button>
                              )
                            }


                            if (
                              result.recordType ===
                              'harvest'
                            ) {
                              const resultHarvest =
                                findHarvest(
                                  result.recordId,
                                )


                              if (
                                !resultHarvest
                              ) {
                                return null
                              }


                              return (
                                <button
                                  key={`${result.recordType}-${result.recordId}`}

                                  type="button"

                                  className="sprig-calendar-chip"

                                  onClick={() => {
                                    closePlanComposer()

                                    onOpenHarvest(
                                      resultHarvest.id,
                                    )
                                  }}
                                >
                                  🧺 Open Harvest
                                </button>
                              )
                            }


                            if (
                                result.recordType ===
                                'purchase'
                              ) {
                                const resultPurchase =
                                  findPurchase(
                                    result.recordId,
                                  )
  
  
                                if (
                                  !resultPurchase
                                ) {
                                  return null
                                }
  
  
                                return (
                                  <button
                                    key={`${result.recordType}-${result.recordId}`}
  
                                    type="button"
  
                                    className="sprig-calendar-chip"
  
                                    onClick={() => {
                                      closePlanComposer()
  
                                      onOpenPurchase(
                                        resultPurchase.id,
                                      )
                                    }}
                                  >
                                    🛒 Open{' '}
                                    {getPurchaseContext(
                                      resultPurchase,
                                    ) ||
                                      'Purchase'}
                                  </button>
                                )
                              }


                            return null
                          },
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}


              {/* =================================
                  KIND
              ================================= */}

              <div className="sprig-calendar-plan-field">
                <span>
                  What are you thinking ahead about?
                </span>

                <div className="sprig-calendar-plan-kind-grid">
                  {GARDEN_PLAN_KIND_OPTIONS.map(
                    option => {
                      const isSelected =
                        planKind ===
                        option.id


                      return (
                        <button
                          key={
                            option.id
                          }

                          type="button"

                          className={`sprig-calendar-plan-kind${
                            isSelected
                              ? ' sprig-calendar-plan-kind--selected'
                              : ''
                          }`}

                          aria-pressed={
                            isSelected
                          }

                          disabled={
                            Boolean(
                              editingPlan &&
                              editingPlan.status !==
                                'planned',
                            )
                          }

                          onClick={() =>
                            choosePlanKind(
                              option.id,
                            )
                          }
                        >
                          <span aria-hidden="true">
                            {option.icon}
                          </span>

                          {option.label}
                        </button>
                      )
                    },
                  )}
                </div>
              </div>


              {/* =================================
                  CUSTOM KIND
              ================================= */}

              {planKind ===
                'other' && (
                <div className="sprig-calendar-plan-field">
                  <label htmlFor="sprig-plan-custom-kind">
                    Your wording
                  </label>

                  <input
                    id="sprig-plan-custom-kind"

                    type="text"

                    value={
                      planCustomKindLabel
                    }

                    onChange={
                      event =>
                        setPlanCustomKindLabel(
                          event.target.value,
                        )
                    }

                    placeholder="What would you call it?"
                  />
                </div>
              )}


              {/* =================================
                  FREE TITLE
              ================================= */}

              {!usesGeneratedTitle && (
                <div className="sprig-calendar-plan-field">
                  <label htmlFor="sprig-plan-title">
                    {getFreePlanPrompt(
                      planKind,
                    )}
                  </label>

                  <input
                    id="sprig-plan-title"

                    type="text"

                    value={
                      planTitle
                    }

                    onChange={
                      event =>
                        setPlanTitle(
                          event.target.value,
                        )
                    }

                    placeholder={
                      getFreePlanPlaceholder(
                        planKind,
                      )
                    }
                  />
                </div>
              )}

              {/* =================================
                  PLANT-OUT SUBJECT
              ================================= */}

{isPlantOutPlan && (
                <div className="sprig-calendar-plan-field">
                  <p className="section-label">
                    Which plant are you planning to plant out?
                  </p>

                  <p>
                    It can already have a Plant Story,
                    or it can be a plant Sprig does not
                    know about yet.
                  </p>


                  <div className="sprig-calendar-plan-kind-grid">
                    <button
                      type="button"

                      className={`sprig-calendar-plan-kind${
                        plantOutSubjectMode ===
                        'existing'
                          ? ' sprig-calendar-plan-kind--selected'
                          : ''
                      }`}

                      aria-pressed={
                        plantOutSubjectMode ===
                        'existing'
                      }

                      onClick={() => {
                        setPlantOutSubjectMode(
                          'existing',
                        )

                        setPlannedPlantName(
                          '',
                        )

                        setPlannedPlantVariety(
                          '',
                        )

                        setPlannedPlantQuantity(
                          '',
                        )
                      }}
                    >
                      <span aria-hidden="true">
                        🌱
                      </span>

                      Existing Plant Story
                    </button>


                    <button
                      type="button"

                      className={`sprig-calendar-plan-kind${
                        plantOutSubjectMode ===
                        'new'
                          ? ' sprig-calendar-plan-kind--selected'
                          : ''
                      }`}

                      aria-pressed={
                        plantOutSubjectMode ===
                        'new'
                      }

                      onClick={() => {
                        setPlantOutSubjectMode(
                          'new',
                        )

                        setSelectedPlanPlantIds(
                          [],
                        )
                      }}
                    >
                      <span aria-hidden="true">
                        🪴
                      </span>

                      Not in Sprig yet
                    </button>
                  </div>


                  {plantOutSubjectMode ===
                    'new' && (
                    <p className="form-whisper">
                      Describe the plant for the Plan.
                      Sprig will not create its Plant
                      Story until you record what
                      actually happened.
                    </p>
                  )}
                </div>
              )}

              {/* =================================
                  FUTURE PLANT
              ================================= */}

              {isFuturePlantPlan && (
                <div className="sprig-calendar-plan-field">
                  {gardenData.growingPlaces.filter(place => selectedPlanPlaceIds.includes(place.id)).map(place =>
                    <details key={place.id} className="field-crop">
                      <summary>Crop history and soil care · {place.name}</summary>
                      <PlantingHistory spot={describePlantingPlace(place, gardenData)} crop={plannedPlantName} />
                    </details>
                  )}
                  <p className="section-label">
                    The plant you are planning
                  </p>

                  <p>
                    This describes what you intend to grow.
                    It does not create a Plant Story yet.
                  </p>


                  <div className="sprig-calendar-plan-field">
                    <label htmlFor="sprig-plan-plant-name">
                      Plant
                    </label>

                    <input
                      id="sprig-plan-plant-name"

                      type="text"

                      value={
                        plannedPlantName
                      }

                      onChange={
                        event =>
                          setPlannedPlantName(
                            event.target.value,
                          )
                      }

                      placeholder="e.g. Potato"
                    />
                  </div>


                  <div className="sprig-calendar-plan-field">
                    <label htmlFor="sprig-plan-plant-variety">
                      Variety
                      <span className="sprig-calendar-plan-optional">
                        {' '}
                        optional
                      </span>
                    </label>

                    <input
                      id="sprig-plan-plant-variety"

                      type="text"

                      value={
                        plannedPlantVariety
                      }

                      onChange={
                        event =>
                          setPlannedPlantVariety(
                            event.target.value,
                          )
                      }

                      placeholder="e.g. Royal Blue"
                    />
                  </div>


                  <div className="sprig-calendar-plan-field">
                    <label htmlFor="sprig-plan-plant-quantity">
                      How many?
                      <span className="sprig-calendar-plan-optional">
                        {' '}
                        optional
                      </span>
                    </label>

                    <input
                      id="sprig-plan-plant-quantity"

                      type="number"

                      min="1"

                      step="1"

                      value={
                        plannedPlantQuantity
                      }

                      onChange={
                        event =>
                          setPlannedPlantQuantity(
                            event.target.value,
                          )
                      }

                      placeholder="e.g. 4"
                    />
                  </div>


                  {generatedPlanTitle && (
                    <div className="sprig-calendar-empty-card">
                      <p className="section-label">
                        Sprig will call this
                      </p>

                      <h3>
                        {generatedPlanTitle}
                      </h3>
                    </div>
                  )}
                </div>
              )}


              {/* =================================
                  EXISTING PLANTS
              ================================= */}

              {usesExistingPlants && (
                <div className="sprig-calendar-plan-field">
                  <p className="section-label">
                    Plant Stories
                  </p>

                  <span>
                    Which existing plants does this involve?{wateringCheck && ' (optional)'}
                  </span>


                  {gardenData.plantStories.length ===
                  0 ? (
                    <div className="sprig-calendar-empty-card">
                      <p>
                        There are no Plant Stories to choose yet.
                      </p>
                    </div>
                  ) : (
                    <div className="sprig-calendar-plan-kind-grid">
                      {gardenData.plantStories.map(
                        plant => {
                          const isSelected =
                            selectedPlanPlantIds.includes(
                              plant.id,
                            )


                          return (
                            <button
                              key={
                                plant.id
                              }

                              type="button"

                              className={`sprig-calendar-plan-kind${
                                isSelected
                                  ? ' sprig-calendar-plan-kind--selected'
                                  : ''
                              }`}

                              aria-pressed={
                                isSelected
                              }

                              onClick={() =>
                                togglePlanPlant(
                                  plant.id,
                                )
                              }
                            >
                              <span aria-hidden="true">
                                🌱
                              </span>

                              {getPlantLabel(
                                plant,
                              )}
                            </button>
                          )
                        },
                      )}
                    </div>
                  )}


                  {generatedPlanTitle && (
                    <div className="sprig-calendar-empty-card">
                      <p className="section-label">
                        Sprig will call this
                      </p>

                      <h3>
                        {generatedPlanTitle}
                      </h3>
                    </div>
                  )}
                </div>
              )}


              {/* =================================
                  GROWING PLACE
              ================================= */}

              {canUseGrowingPlace && (
                <div className="sprig-calendar-plan-field">
                  <p className="section-label">
                    Growing Place
                  </p>

                  <span>
                    Where are you thinking?
                    <span className="sprig-calendar-plan-optional">
                      {' '}
                      optional
                    </span>
                  </span>


                  {gardenData.growingPlaces.length ===
                  0 ? (
                    <div className="sprig-calendar-empty-card">
                      <p>
                        No Growing Places are saved yet.
                      </p>
                    </div>
                  ) : (
                    <div className="sprig-calendar-plan-kind-grid">
                      {gardenData.growingPlaces.map(
                        place => {
                          const isSelected =
                            selectedPlanPlaceIds.includes(
                              place.id,
                            )


                          return (
                            <button
                              key={
                                place.id
                              }

                              type="button"

                              className={`sprig-calendar-plan-kind${
                                isSelected
                                  ? ' sprig-calendar-plan-kind--selected'
                                  : ''
                              }`}

                              aria-pressed={
                                isSelected
                              }

                              onClick={() =>
                                togglePlanPlace(
                                  place.id,
                                )
                              }
                            >
                              <span aria-hidden="true">
                                🪴
                              </span>

                              {place.name}
                            </button>
                          )
                        },
                      )}
                    </div>
                  )}
                </div>
              )}


              {/* =================================
                  GROWING RECIPE
              ================================= */}

              {canUseGrowingSetup && (
                <div className="sprig-calendar-plan-field">
                  <p className="section-label">
                    Growing Recipe
                  </p>

                  <span>
                    What are you thinking of growing it in?
                    <span className="sprig-calendar-plan-optional">
                      {' '}
                      optional
                    </span>
                  </span>


                  {(
                    gardenData.growingSetups ??
                    []
                  ).length ===
                  0 ? (
                    <div className="sprig-calendar-empty-card">
                      <p>
                        No Growing Recipes are saved yet.
                      </p>
                    </div>
                  ) : (
                    <div className="sprig-calendar-plan-kind-grid">
                      {(
                        gardenData.growingSetups ??
                        []
                      ).map(
                        setup => {
                          const isSelected =
                            selectedPlanSetupIds.includes(
                              setup.id,
                            )


                          return (
                            <button
                              key={
                                setup.id
                              }

                              type="button"

                              className={`sprig-calendar-plan-kind${
                                isSelected
                                  ? ' sprig-calendar-plan-kind--selected'
                                  : ''
                              }`}

                              aria-pressed={
                                isSelected
                              }

                              onClick={() =>
                                togglePlanSetup(
                                  setup.id,
                                )
                              }
                            >
                              <span aria-hidden="true">
                                🧺
                              </span>

                              {setup.name}
                            </button>
                          )
                        },
                      )}
                    </div>
                  )}
                </div>
              )}


              {/* =================================
                  BUY EXPLANATION
              ================================= */}

              {planKind ===
                'buy' && (
                <div className="sprig-calendar-empty-card">
                  <p className="section-label">
                    A future purchase
                  </p>

                  <p>
                    Save what you intend to buy here.
                    When you actually buy it, “Record what happened”
                    will open a real Purchase record with this Plan
                    carried forward as its starting point.
                  </p>
                </div>
              )}


              {/* =================================
                  WHEN
              ================================= */}

              <div className="sprig-calendar-plan-field">
                <span>
                  When are you planning this?
                </span>

                <div className="sprig-calendar-plan-kind-grid">
                  <button
                    type="button"

                    className={`sprig-calendar-plan-kind${
                      planDateMode ===
                        'single'
                        ? ' sprig-calendar-plan-kind--selected'
                        : ''
                    }`}

                    aria-pressed={
                      planDateMode ===
                      'single'
                    }

                    onClick={() => {
                      setPlanDateMode(
                        'single',
                      )

                      setPlanEndDate(
                        '',
                      )
                    }}
                  >
                    One day
                  </button>


                  <button
                    type="button"

                    className={`sprig-calendar-plan-kind${
                      planDateMode ===
                        'range'
                        ? ' sprig-calendar-plan-kind--selected'
                        : ''
                    }`}

                    aria-pressed={
                      planDateMode ===
                      'range'
                    }

                    onClick={() =>
                      setPlanDateMode(
                        'range',
                      )
                    }
                  >
                    A date range
                  </button>
                </div>
              </div>


              {planDateMode ===
                'single' ? (
                <div className="sprig-calendar-plan-field">
                  <label htmlFor="sprig-plan-date">
                    Planned date
                  </label>

                  <input
                    id="sprig-plan-date"

                    type="date"

                    value={
                      planDate
                    }

                    onChange={
                      event =>
                        setPlanDate(
                          event.target.value,
                        )
                    }
                  />
                </div>
              ) : (
                <div className="sprig-calendar-plan-date-grid">
                  <div className="sprig-calendar-plan-field">
                    <label htmlFor="sprig-plan-date">
                      Start date
                    </label>

                    <input
                      id="sprig-plan-date"

                      type="date"

                      value={
                        planDate
                      }

                      onChange={
                        event => {
                          const nextDate =
                            event.target.value


                          setPlanDate(
                            nextDate,
                          )


                          if (
                            planEndDate &&
                            nextDate &&
                            planEndDate <
                              nextDate
                          ) {
                            setPlanEndDate(
                              '',
                            )
                          }
                        }
                      }
                    />
                  </div>


                  <div className="sprig-calendar-plan-field">
                    <label htmlFor="sprig-plan-end-date">
                      End date
                    </label>

                    <input
                      id="sprig-plan-end-date"

                      type="date"

                      min={
                        planDate ||
                        undefined
                      }

                      value={
                        planEndDate
                      }

                      onChange={
                        event =>
                          setPlanEndDate(
                            event.target.value,
                          )
                      }
                    />
                  </div>
                </div>
              )}


              {/* =================================
                  TIMING
              ================================= */}

              {canProjectHarvest &&
                planTimingReference && (
                <GardenTimingCalculator
                  referenceType={
                    planTimingReference
                  }

                  referenceDate={
                    planDate
                  }

                  referenceEndDate={
                    planDateMode ===
                      'range'
                      ? planEndDate
                      : undefined
                  }

                  daysMin={
                    planTimingDaysMin
                  }

                  daysMax={
                    planTimingDaysMax
                  }

                  onTimingChange={(
                    daysMin,
                    daysMax,
                  ) => {
                    setPlanTimingDaysMin(
                      daysMin,
                    )

                    setPlanTimingDaysMax(
                      daysMax,
                    )
                  }}

                  allowDirectionSwitch={
                    false
                  }

                  direction="forward"

                  showDateInputs={
                    false
                  }

                  title="Work out the dates as you plan"

                  intro="Enter the growing time you expect and Sprig will count the calendar for you immediately."
                />
              )}


              {/* =================================
                  NOTES
              ================================= */}

              <div className="sprig-calendar-plan-field">
                <label htmlFor="sprig-plan-notes">
                  A note for later
                  <span className="sprig-calendar-plan-optional">
                    {' '}
                    optional
                  </span>
                </label>

                <textarea
                  id="sprig-plan-notes"

                  value={
                    planNotes
                  }

                  onChange={
                    event =>
                      setPlanNotes(
                        event.target.value,
                      )
                  }

                  rows={
                    4
                  }

                  placeholder="Anything future-you will want to remember?"
                />
              </div>


              {/* =================================
                  PLAN LIFECYCLE
              ================================= */}

              {editingPlan?.status ===
                'planned' && (
                <div className="sprig-calendar-empty-card">
                  <p className="section-label">
                    When the garden catches up
                  </p>

                  <h3>
                    {wateringCheck ? 'How did the check go?' : 'Record reality separately'}
                  </h3>

                  <p>
                    {wateringCheck
                      ? 'Mark this check done even if no water was needed. It won’t log watering automatically.'
                      : 'The Plan stays as what you intended. Sprig will open the real record with what this Plan already knows, and you can change anything that happened differently.'}
                  </p>


                  {canRecordEditingPlan && (
                    <button
                      type="button"

                      className="sprig-calendar-plan-save"

                      onClick={
                        wateringCheck ? () => updateEditingPlanStatus('recorded') : recordEditingPlan
                      }
                    >
                      {wateringCheck ? 'Mark check done' : 'Record what happened'}
                    </button>
                  )}


                  <button
                    type="button"

                    className="sprig-calendar-plan-cancel"

                    onClick={() =>
                      updateEditingPlanStatus(
                        'not-done',
                      )
                    }
                  >
                    {wateringCheck ? 'Skip this check' : 'Decided not to'}
                  </button>
                </div>
              )}


              {editingPlan?.status ===
                'not-done' && (
                <div className="sprig-calendar-empty-card">
                  <p className="section-label">
                    Changed your mind?
                  </p>

                  <button
                    type="button"

                    className="sprig-calendar-plan-save"

                    onClick={() =>
                      updateEditingPlanStatus(
                        'planned',
                      )
                    }
                  >
                    Put this Plan back
                  </button>
                </div>
              )}


              {/* =================================
                  ACTIONS
              ================================= */}

              <div className="sprig-calendar-plan-actions">

                <button
                  type="button"

                  className="sprig-calendar-plan-cancel"

                  onClick={
                    closePlanComposer
                  }
                >
                  {editingPlan?.status ===
                  'recorded'
                    ? 'Close'
                    : 'Leave it for now'}
                </button>


                {(
                  !editingPlan ||
                  editingPlan.status ===
                    'planned'
                ) && (
                  <button
                    type="button"

                    className="sprig-calendar-plan-save"

                    disabled={
                      !generatedPlanTitle.trim() ||
                      !planDate ||
                      (
                        planDateMode ===
                          'range' &&
                        !planEndDate
                      )
                    }

                    onClick={
                      savePlan
                    }
                  >
                    {isEditingPlan
                      ? 'Save changes'
                      : 'Add this plan'}
                  </button>
                )}
              </div>
            </FormTemplate>
          </div>
        )}

    </FunctionPageTemplate>
  )
}


export default Calendar
