import type { WateringCheckDraft } from './utils/wateringChecks';
import { GardenNicknameContext } from './components/sprig/gardenNicknameContext';
import Archives from './pages/Archives';
import { readSprigTrialLink } from './utils/sprigTrialAi';
import {
  useEffect,
  useEffectEvent,
  useCallback,
  useRef,
  useState,
} from 'react';

import { useNavigationScroll } from './hooks/useNavigationScroll';

import './css/App.css';
import './css/sprig-print.css';

import AppLibrary from './components/app/AppLibrary';

import AddEventForm from './components/forms/AddEventForm';
import AddPlantForm from './components/forms/AddPlantForm';
import SprigMoment from './components/sprig/SprigMoment';
import GardenNicknameEditor from './components/sprig/GardenNicknameEditor';
import FunctionPageTemplate from './components/templates/FunctionPageTemplate';
import { normalizeGardenNickname, persistGardenNickname, readGardenNickname } from './utils/gardenNickname';
import { getSprigSetbackMoment, readSprigContextMemory, resolveSprigContextMoment, type SprigSetback } from './utils/sprigMoments';
import AddRecipeForm from './components/forms/AddRecipeForm';
import AddGrowingPlaceForm from './components/forms/AddGrowingPlaceForm';
import AddIngredientForm from './components/forms/AddIngredientForm';
import AddProductForm from './components/forms/AddProductForm';
import AddHarvestForm from './components/forms/AddHarvestForm';
import QuickObservationForm from './components/forms/QuickObservationForm';

import PurchaseEditor from './components/purchases/PurchaseEditor';

import HarvestDetail from './pages/HarvestDetail';
import Journal from './pages/Journal';
import JournalEntryDetail from './pages/JournalEntryDetail';
import Plants from './pages/Plants';
import PlantDetail from './pages/PlantDetail';
import Harvest from './pages/Harvest';
import Gate from './pages/Gate';
import Welcome from './pages/Welcome';
import GettingStarted from './pages/GettingStarted';

import GardenPlaces, {
  type GrowingSection,
  type GrowingSetupSection,
} from './pages/GrowingPlaces';

import Compost, { CompostApplicationForm, CompostHistory } from './pages/Compost';
import GrowingPlaceDetail from './pages/GrowingPlaceDetail';
import { buildGrowingPlaceHistory } from './utils/growingPlaceHistory';
import { gardenMapHash } from './components/navigation/appNavigation';
import BackupRestore from './pages/BackupRestore';
import GardenSyncPanel from './components/navigation/GardenSyncPanel';
import useGardenSync from './hooks/useGardenSync';
import PlantComparison from './pages/PlantComparison';
import Comparisons from './pages/Comparisons';
import Calendar from './pages/Calendar';
import GlobalSearch from './pages/GlobalSearch';
import GardenKnowledge from './pages/GardenKnowledge';
import GardenTrials from './pages/GardenTrials';
import type { PlantingTrialDraft } from './components/knowledge/PlantingCompanions';
import GardenGallery from './pages/GardenGallery';
import AskSprig from './pages/AskSprig';
import SprigSmart from './pages/SprigSmart';
import GardenInvestigations from './pages/GardenInvestigations';
import GardenImports from './pages/GardenImports';
import GardenWeather from './pages/GardenWeather';
import { hasGardenImportSource } from './utils/gardenImports';
import { addHistoricalWeather } from './utils/weatherReadings';
import { forecastLocationKey, isWeatherLocation, loadSharedLocalForecast, supportsLocalForecast } from './utils/localWeatherForecast';

import type {
  GlobalSearchItem,
} from './utils/globalSearchUtils';

import type {
  AppPage,
} from './types/navigation';

import {
  initializeGardenData,
  loadGardenData,
  saveGardenData,
  saveGardenNickname,
} from './services/storage';

import {
  downloadGardenBackup,
} from './services/backup';

import {
  splitPlantStory,
  type PlantStorySplitRequest,
} from './utils/plantLineage';

import type {
  GardenData,
  GardenEvent,
  GardenInvestigation,
  GardenNote,
  GardenImportSource,
  GardenWeatherReading,
  HistoricalWeatherDay,
  GardenPlan,
  GardenProduct,
  GardenTrial,
  GrowingPlace,
  GrowingSetup,
  Ingredient,
  KnowledgeRelationshipTargetType,
  PlantStory,
  PurchaseRecord,
  HarvestRecord,
  SavedComparison,
} from './types';


type SprigLibraryDestination =
  | 'library'
  | 'growing-recipes'
  | 'growing-own-mix'
  | 'growing-bought-mix'
  | 'growing-system'
  | 'growing-ground-type'
  | 'ingredients'
  | 'products'
  | null;


interface SprigLibraryRecordDestination {
  recipeId: string | null;
  ingredientId: string | null;
  productId: string | null;
}


const EMPTY_LIBRARY_RECORD_DESTINATION:
  SprigLibraryRecordDestination = {
    recipeId: null,
    ingredientId: null,
    productId: null,
  };


type SprigKnowledgeRecordType =
  | 'garden-note'
  | 'plant-reference'
  | 'saved-source';


interface SprigKnowledgeRecordDestination {
  sourceType:
    SprigKnowledgeRecordType;

  recordId:
    string;
}


interface SprigJourneyState {
  compostBatchId: string | null;
  activePage:
    AppPage;

  selectedPlantId:
    string | null;

  selectedEventId:
    string | null;

  selectedHarvestId:
    string | null;

  selectedGrowingPlaceId:
    string | null;

  growingSection:
    GrowingSection;

  growingSetupSection:
    GrowingSetupSection;

  selectedKnowledgeRecord:
    SprigKnowledgeRecordDestination | null;

  selectedGardenTrialId:
    string | null;

  selectedInvestigationId: string | null;
  selectedGardenImport: { batchId: string; itemId?: string } | null;
  selectedWeatherReadingId: string | null;

  libraryRecordToOpen:
    SprigLibraryRecordDestination;

  libraryViewToOpen:
    SprigLibraryDestination;

  comparisonPlantIds:
    string[];

  activeSavedComparisonId:
    string | null;

  label:
    string;

  scrollY:
    number;
}


function AppContent({ legacyNickname, reportNickname, consumeLegacyNickname }: {
  legacyNickname: string;
  reportNickname: (value: string) => void;
  consumeLegacyNickname: () => void;
}) {

  /* =======================================
     GARDEN DATA
  ======================================= */

  const [
    gardenData,
    setGardenData,
  ] =
    useState(
      loadGardenData,
    );


  /* =======================================
     DATABASE STARTUP
  ======================================= */

  const [
    isGardenDatabaseReady,
    setIsGardenDatabaseReady,
  ] =
    useState(
      false,
    );


  const [
    gardenDatabaseError,
    setGardenDatabaseError,
  ] =
    useState<
      string | null
    >(
      null,
    );
  const gardenSync = useGardenSync(gardenData, isGardenDatabaseReady && !gardenDatabaseError, setGardenData, legacyNickname);
  const gardenerNickname = gardenData.gardenerNickname?.value ?? legacyNickname;
  useEffect(() => { reportNickname(gardenerNickname); }, [gardenerNickname, reportNickname]);
  useEffect(() => {
    if (gardenData.gardenerNickname) consumeLegacyNickname();
  }, [gardenData.gardenerNickname, consumeLegacyNickname]);

  async function saveGardenerNickname(value: string) {
    if (!isGardenDatabaseReady || gardenDatabaseError) return false;
    const nickname = normalizeGardenNickname(value);
    if (!await saveGardenNickname(nickname, gardenData.gardenerNickname)) return false;
    setGardenData(current => ({ ...current, gardenerNickname: { value: nickname, kind: 'explicit' } }));
    return true;
  }

  const [automaticWeatherError, setAutomaticWeatherError] = useState(false);
  const automaticWeatherLocation = gardenData.weatherLocation;

  const saveAutomaticWeather = useEffectEvent(async (location: NonNullable<GardenData['weatherLocation']>, days: HistoricalWeatherDay[]) => {
    const current = gardenData.weatherLocation;
    if (!current?.autoLoad || forecastLocationKey(current) !== forecastLocationKey(location)) return;
    const previous = gardenData.weatherReadings ?? [];
    const weatherReadings = addHistoricalWeather(previous, days);
    if (weatherReadings.length === previous.length && !automaticWeatherError) return;
    const updatedGarden = { ...gardenData, weatherReadings };
    setGardenData(updatedGarden);
    if (!await saveGardenData(updatedGarden)) throw new Error('Could not save automatic weather.');
  });

  useEffect(() => {
    if (!isGardenDatabaseReady || !supportsLocalForecast() ||
        !isWeatherLocation(automaticWeatherLocation) || !automaticWeatherLocation.autoLoad) return;
    const location = automaticWeatherLocation;
    let active = true;
    let running = false;
    let retryAfter = 0;

    async function refresh() {
      if (!active || running || document.hidden || !navigator.onLine || Date.now() < retryAfter) return;
      running = true;
      retryAfter = Date.now() + 10 * 60_000;
      try {
        const forecast = await loadSharedLocalForecast(location);
        if (!active) return;
        const capturedAt = new Date().toISOString();
        await saveAutomaticWeather(location, forecast.completedDays.map(day => ({
          ...day, source: 'open-meteo', capturedAt,
          locationKey: forecastLocationKey(location), locationLabel: location.label,
        })));
        if (active) setAutomaticWeatherError(false);
      } catch {
        if (active) setAutomaticWeatherError(true);
      } finally {
        running = false;
      }
    }

    void refresh();
    const timer = window.setInterval(refresh, 10 * 60_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [automaticWeatherLocation, isGardenDatabaseReady]);


  useEffect(
    () => {
      let isCancelled =
        false;


      async function startSprigGarden() {
        try {
          const loadedGarden =
            await initializeGardenData();


          if (
            isCancelled
          ) {
            return;
          }


          setGardenData(
            loadedGarden,
          );

          setGardenDatabaseError(
            null,
          );

          setIsGardenDatabaseReady(
            true,
          );
        }
        catch (
          error
        ) {
          console.error(
            'Sprig database startup failed:',
            error,
          );


          if (
            isCancelled
          ) {
            return;
          }


          const message =
            error instanceof Error
              ? error.message
              : 'Sprig could not safely open the garden database.';


          setGardenDatabaseError(
            message,
          );

          setIsGardenDatabaseReady(
            true,
          );
        }
      }


      void startSprigGarden();


      return () => {
        isCancelled =
          true;
      };
    },
    [],
  );


  /* =======================================
     ENTRY
  ======================================= */

  const [
    hasEnteredGarden,
    setHasEnteredGarden,
  ] =
    useState(
      () => Boolean(readSprigTrialLink()),
    );


  /* =======================================
     FORM STATE
  ======================================= */

  const [
    isAddPlantOpen,
    setIsAddPlantOpen,
  ] =
    useState(
      false,
    );


  const [isQuickObservationOpen, setIsQuickObservationOpen] = useState(false);
  const [justSavedObservationId, setJustSavedObservationId] = useState<string>();
  const [firstSprigPlant, setFirstSprigPlant] = useState<{ id: string; page: 'gate' | 'plants' }>();
  const [justSavedHarvestId, setJustSavedHarvestId] = useState<string>();
  const [sprigHarvestDismissed, setSprigHarvestDismissed] = useState<string>();
  const [justSavedSetback, setJustSavedSetback] = useState<SprigSetback>();

  function registerSavedSetback(garden: GardenData, kind: SprigSetback['kind'], targetId: string) {
    const day = new Date();
    const ymd = [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-');
    const memory = readSprigContextMemory();
    const setback = getSprigSetbackMoment(garden, memory, ymd, { kind, targetId });
    if (setback) {
      resolveSprigContextMoment(memory, setback.id);
      setJustSavedSetback(setback);
    }
    return setback;
  }
  function renderSavedPestSupport(setback: SprigSetback) {
    return <SprigMoment mood="peek" line={setback.line}
      onDismiss={() => setJustSavedSetback(undefined)}
      action={{ label: 'Pest and plant care', onClick: () => {
        setJustSavedSetback(undefined);
        window.location.hash = 'sprig-planting-soil-care';
        handleNavigate('calendar');
      } }} />;
  }
  const [sprigGalleryTipDismissed, setSprigGalleryTipDismissed] = useState(() => {
    try { return localStorage.getItem('gom-sprig-gallery-observation-tip-dismissed') === '1'; } catch { return false; }
  });
  const [placeChangeEditorId, setPlaceChangeEditorId] = useState<string>();

  const [sprigJournalNotes, setSprigJournalNotes] = useState<string>();

  const [
    isAddEventOpen,
    setIsAddEventOpen,
  ] =
    useState(
      false,
    );


  const [
    isAddHarvestOpen,
    setIsAddHarvestOpen,
  ] =
    useState(
      false,
    );


  const [
    harvestEditorRecord,
    setHarvestEditorRecord,
  ] =
    useState<
      HarvestRecord | null
    >(
      null,
    );
  const [harvestObservationId, setHarvestObservationId] = useState<string>();
  const [plantObservationId, setPlantObservationId] = useState<string>();


  const [
    harvestInitialPlantStoryIds,
    setHarvestInitialPlantStoryIds,
  ] =
    useState<
      string[]
    >(
      [],
    );


  const [
    harvestInitialPlantsLocked,
    setHarvestInitialPlantsLocked,
  ] =
    useState(
      false,
    );


  const [
    isAddRecipeOpen,
    setIsAddRecipeOpen,
  ] =
    useState(
      false,
    );


    const [
      isAddGrowingPlaceOpen,
      setIsAddGrowingPlaceOpen,
    ] =
      useState(
        false,
      );
  
  
    const [
      isAddIngredientOpen,
      setIsAddIngredientOpen,
    ] =
      useState(
        false,
      );
  
  
    const [
      isAddProductOpen,
      setIsAddProductOpen,
    ] =
      useState(
        false,
      );
  
  
    /* =======================================
       PLAN → REALITY
    ======================================= */

  const [
    planToRecord,
    setPlanToRecord,
  ] =
    useState<
      GardenPlan | null
    >(
      null,
    );


  /* =======================================
     SELECTED RECORDS
  ======================================= */

  const [
    selectedPlantId,
    setSelectedPlantId,
  ] =
    useState<
      string | null
    >(
      null,
    );


  const [
    selectedEventId,
    setSelectedEventId,
  ] =
    useState<
      string | null
    >(
      null,
    );


  const [
    selectedHarvestId,
    setSelectedHarvestId,
  ] =
    useState<
      string | null
    >(
      null,
    );


  const [
    selectedGrowingPlaceId,
    setSelectedGrowingPlaceId,
  ] =
    useState<
      string | null
    >(
      null,
    );


  const [
    growingPlaceToEdit,
    setGrowingPlaceToEdit,
  ] =
    useState<
      GrowingPlace | null
    >(
      null,
    );


  const [
    growingSection,
    setGrowingSection,
  ] =
    useState<GrowingSection>(
      'places',
    );


  const [
    growingSetupSection,
    setGrowingSetupSection,
  ] =
    useState<GrowingSetupSection>(
      'overview',
    );


  const [
    selectedKnowledgeRecord,
    setSelectedKnowledgeRecord,
  ] =
    useState<
      SprigKnowledgeRecordDestination | null
    >(
      null,
    );


  const [
    selectedGardenTrialId,
    setSelectedGardenTrialId,
  ] =
    useState<
      string | null
    >(
      null,
    );


  const [selectedInvestigationId, setSelectedInvestigationId] = useState<string | null>(null);
  const [selectedGardenImport, setSelectedGardenImport] = useState<SprigJourneyState['selectedGardenImport']>(null);
  const [selectedWeatherReadingId, setSelectedWeatherReadingId] = useState<string | null>(null);
  const [investigationNoteId, setInvestigationNoteId] = useState<string | null>(null);
  const [trialInvestigationId, setTrialInvestigationId] = useState<string | null>(null);
  const [trialObservationId, setTrialObservationId] = useState<string>();
  const [wateringCheckDraft, setWateringCheckDraft] = useState<WateringCheckDraft>();
  const [plantingTrialDraft, setPlantingTrialDraft] = useState<PlantingTrialDraft>();
  const [plantingHelpQuestion, setPlantingHelpQuestion] = useState('');

  const [
    selectedPurchase,
    setSelectedPurchase,
  ] =
    useState<
      PurchaseRecord | null
    >(
      null,
    );


  /* =======================================
     COMPARISON
  ======================================= */

  const [
    comparisonPlantIds,
    setComparisonPlantIds,
  ] =
    useState<
      string[]
    >(
      [],
    );


  const [
    activeSavedComparisonId,
    setActiveSavedComparisonId,
  ] =
    useState<
      string | null
    >(
      null,
    );


  /* =======================================
     LIBRARY DESTINATION
  ======================================= */

  const [
    libraryRecordToOpen,
    setLibraryRecordToOpen,
  ] =
    useState<
      SprigLibraryRecordDestination
    >({
      ...EMPTY_LIBRARY_RECORD_DESTINATION,
    });


  const [
    libraryViewToOpen,
    setLibraryViewToOpen,
  ] =
    useState<
      SprigLibraryDestination
    >(
      null,
    );


  /* =======================================
     CALENDAR DESTINATION
  ======================================= */

  const [
    calendarDateToOpen,
    setCalendarDateToOpen,
  ] =
    useState<
      string | null
    >(
      null,
    );


  const [
    calendarPlanIdToOpen,
    setCalendarPlanIdToOpen,
  ] =
    useState<
      string | null
    >(
      null,
    );


  /* =======================================
     ACTIVE APP PAGE
  ======================================= */

  const [
    activePage,
    setActivePageState,
  ] =
    useState<
      AppPage
    >(
      () => {
        if (readSprigTrialLink()) return 'ask-sprig';
        const destination = new URLSearchParams(window.location.search).get('tourPage');
        switch (destination) {
          case 'backup':
          case 'compost':
          case 'calendar':
          case 'growing-places':
          case 'weather':
          case 'sprig-smart':
          case 'plants':
          case 'journal':
          case 'garden-notes':
          case 'garden-almanac':
          case 'ask-sprig':
            return destination;
          default:
            return 'gate';
        }
      },
    );


  const [compostBatchId, setCompostBatchId] = useState<string | null>(null);
  const compostSavePending = useRef(false);


  /* =======================================
     NAVIGATION JOURNEY
  ======================================= */

  const [
    journeyHistory,
    setJourneyHistory,
  ] =
    useState<
      SprigJourneyState[]
    >(
      [],
    );


  /* =======================================
     PAGE JOURNEY LABEL
  ======================================= */

  function getPageJourneyLabel(
    page:
      AppPage,
  ):
    string {
    switch (
      page
    ) {
      case 'gate':
        return 'Garden Gate';
      case 'compost':
        return 'Compost';
      case 'how-to-use':
        return 'How to use Garden of Mine';

      case 'plants':
        return 'Plants';

      case 'comparisons':
        return 'Comparisons';

      case 'comparison':
        return 'Comparison';

      case 'growing-places':
        return 'Growing';

      case 'journal':
        return 'Journal';

      case 'harvest':
        return 'Harvests';

      case 'calendar':
        return 'Calendar';

      case 'search':
        return 'Search Sprig';

      case 'garden-notes':
        return 'Garden Notes';

      case 'garden-almanac':
        return 'Garden Almanac';

      case 'plant-reference':
        return 'Plant Reference';

      case 'saved-sources':
        return 'Saved Tips & Sources';

      case 'garden-trials':
        return 'Garden Trials';

      case 'ask-sprig':
        return 'Ask Sprig';

      case 'sprig-smart':
        return 'Sprig Smart';

      case 'investigations':
        return 'Sprig Investigations';

      case 'garden-imports':
        return 'Garden Imports';

      case 'weather':
        return 'Garden Weather';

      case 'garden-gallery':
        return 'Garden Gallery';

      case 'library':
        return 'Garden Library';

      case 'backup':
        return 'Backup & Restore';

      default:
        return 'Sprig';
    }
  }


  /* =======================================
     CURRENT JOURNEY LABEL
  ======================================= */

  function getCurrentJourneyLabel():
    string {
    if (activePage === 'compost' && compostBatchId) {
      const batch = gardenData.compost?.batches.find(item => item.id === compostBatchId);
      const setup = gardenData.compost?.setups.find(item => item.id === batch?.setupId);
      if (batch && setup) return setup.name + ' · ' + batch.started;
    }
    if (activePage === 'weather') {
      const reading = gardenData.weatherReadings?.find(item => item.id === selectedWeatherReadingId);
      return reading ? `${reading.sourceName} · ${reading.date}` : 'Garden Weather';
    }
    if (activePage === 'garden-imports') {
      return (gardenData.gardenImportBatches ?? []).find(item => item.id === selectedGardenImport?.batchId)?.title ??
        'Garden Imports';
    }
    if (activePage === 'investigations') {
      return (gardenData.gardenInvestigations ?? []).find(item => item.id === selectedInvestigationId)?.title ??
        'Sprig Investigations';
    }

    if (
      selectedPlantId
    ) {
      const plant =
        gardenData
          .plantStories
          .find(
            story =>
              story.id ===
              selectedPlantId,
          );


      if (
        plant
      ) {
        return (
          plant.displayName ||
          plant.variety ||
          plant.plantName ||
          'Plant Story'
        );
      }
    }


    if (
      selectedEventId
    ) {
      const event =
        gardenData.events.find(
          gardenEvent =>
            gardenEvent.id ===
            selectedEventId,
        );


      if (
        event
      ) {
        return (
          event.title ||
          'Journal Entry'
        );
      }
    }


    if (
      selectedHarvestId
    ) {
      const harvest =
        gardenData
          .harvests
          .find(
            item =>
              item.id ===
              selectedHarvestId,
          );


      if (
        harvest
      ) {
        const names =
          harvest
            .plantStoryIds
            .map(
              plantId => {
                const plant =
                  gardenData
                    .plantStories
                    .find(
                      story =>
                        story.id ===
                        plantId,
                    );


                if (
                  !plant
                ) {
                  return null;
                }


                return (
                  plant.displayName ||
                  plant.variety ||
                  plant.plantName ||
                  null
                );
              },
            )
            .filter(
              (
                name,
              ): name is string =>
                Boolean(
                  name,
                ),
            );


        if (
          names.length ===
          1
        ) {
          return `${names[0]} Harvest`;
        }


        return 'Harvest Story';
      }
    }


    if (
      selectedGrowingPlaceId
    ) {
      const place =
        gardenData
          .growingPlaces
          .find(
            item =>
              item.id ===
              selectedGrowingPlaceId,
          );


      if (
        place
      ) {
        return (
          place.name ||
          'Growing Place'
        );
      }
    }


    if (
      selectedKnowledgeRecord
    ) {
      if (
        selectedKnowledgeRecord
          .sourceType ===
        'garden-note'
      ) {
        const note =
          (
            gardenData
              .gardenNotes ??
            []
          ).find(
            item =>
              item.id ===
              selectedKnowledgeRecord
                .recordId,
          );


        if (
          note
        ) {
          return (
            note.title?.trim() ||
            note.body
              .split(
                /\r?\n/,
              )
              .map(
                line =>
                  line.trim(),
              )
              .find(
                Boolean,
              ) ||
            'Garden Note'
          );
        }
      }


      if (
        selectedKnowledgeRecord
          .sourceType ===
        'plant-reference'
      ) {
        const reference =
          (
            gardenData
              .plantReferences ??
            []
          ).find(
            item =>
              item.id ===
              selectedKnowledgeRecord
                .recordId,
          );


        if (
          reference
        ) {
          return (
            [
              reference.plantName,
              reference.variety,
            ]
              .filter(
                Boolean,
              )
              .join(
                ' · ',
              ) ||
            'Plant Reference'
          );
        }
      }


      if (
        selectedKnowledgeRecord
          .sourceType ===
        'saved-source'
      ) {
        const source =
          (
            gardenData
              .savedKnowledgeSources ??
            []
          ).find(
            item =>
              item.id ===
              selectedKnowledgeRecord
                .recordId,
          );


        if (
          source
        ) {
          return (
            source.title ||
            'Saved Tip / Source'
          );
        }
      }
    }


    if (
      selectedGardenTrialId
    ) {
      const trial =
        (
          gardenData
            .gardenTrials ??
          []
        ).find(
          item =>
            item.id ===
              selectedGardenTrialId,
        );


      if (
        trial
      ) {
        return (
          trial.title ||
          'Garden Trial'
        );
      }
    }


    if (
      libraryRecordToOpen
        .recipeId
    ) {
      const recipe =
        gardenData
          .growingSetups
          .find(
            item =>
              item.id ===
              libraryRecordToOpen
                .recipeId,
          );


      if (
        recipe
      ) {
        return (
          recipe.name ||
          'Growing Setup'
        );
      }
    }


    if (
      libraryRecordToOpen
        .ingredientId
    ) {
      const ingredient =
        (
          gardenData
            .ingredients ??
          []
        ).find(
          item =>
            item.id ===
              libraryRecordToOpen
                .ingredientId,
        );


      if (
        ingredient
      ) {
        return (
          ingredient.name ||
          'Ingredient'
        );
      }
    }


    if (
      activePage ===
      'growing-places'
    ) {
      if (
        growingSection ===
        'setups'
      ) {
        switch (
          growingSetupSection
        ) {
          case 'own-mix':
            return 'My Recipes';

          case 'bought-mix':
            return 'Bought Mixes';

          case 'growing-system':
            return 'Growing Systems';

          case 'ground-type':
            return 'Ground Types';

          default:
            return 'Growing Setups';
        }
      }


      switch (
        growingSection
      ) {
        case 'places':
          return 'Growing Places';

        case 'ingredients':
          return 'Ingredients';

        case 'products':
          return 'Products';

        default:
          return 'Growing';
      }
    }


    if (
      activePage ===
      'library'
    ) {
      switch (
        libraryViewToOpen
      ) {
        case 'growing-own-mix':
          return 'My Recipes';

        case 'growing-bought-mix':
          return 'Bought Mixes';

        case 'growing-system':
          return 'Growing Systems';

        case 'growing-ground-type':
          return 'Ground Types';

        case 'growing-recipes':
          return 'What the Garden Grows In';

        case 'ingredients':
          return 'Ingredients';

        case 'products':
          return 'Products';

        default:
          return 'Garden Library';
      }
    }


    if (
      activePage ===
      'comparison'
    ) {
      return 'Comparison';
    }


    return getPageJourneyLabel(
      activePage,
    );
  }


  /* =======================================
     CURRENT JOURNEY STATE
  ======================================= */

  function getCurrentJourneyState():
    SprigJourneyState {
    return {
      activePage,
      compostBatchId,

      selectedPlantId,

      selectedEventId,

      selectedHarvestId,

      selectedGrowingPlaceId,

      growingSection,

      growingSetupSection,

      selectedKnowledgeRecord:
        selectedKnowledgeRecord
          ? {
              ...selectedKnowledgeRecord,
            }
          : null,

      selectedGardenTrialId,
      selectedInvestigationId,
      selectedGardenImport,
      selectedWeatherReadingId,

      libraryRecordToOpen: {
        ...libraryRecordToOpen,
      },

      libraryViewToOpen,

      comparisonPlantIds: [
        ...comparisonPlantIds,
      ],

      activeSavedComparisonId,

      label:
        getCurrentJourneyLabel(),

      scrollY:
        window.scrollY,
    };
  }


  /* =======================================
     NAVIGATION SCROLL

     Forward navigation begins at the top.
     Journey Back restores the gardener's
     previous reading position.
  ======================================= */

  const scrollAfterNavigation = useNavigationScroll();

  function setActivePage(page: AppPage) {
    setActivePageState(page);
    if (page !== activePage) scrollAfterNavigation(0);
  }


  /* =======================================
     REMEMBER CURRENT JOURNEY
  ======================================= */

  function rememberCurrentJourneyState() {
    const current =
      getCurrentJourneyState();


    setJourneyHistory(
      history => [
        ...history,
        current,
      ],
    );


    scrollAfterNavigation(
      0,
    );
  }


  const previousJourneyState =
    journeyHistory[
      journeyHistory.length -
      1
    ] ??
    null;


  const journeyBackLabel =
    previousJourneyState
      ? previousJourneyState.label
      : null;


  /* =======================================
     CLOSE TRANSIENT NAVIGATION STATE
  ======================================= */

  function closeTransientNavigationState() {
    setInvestigationNoteId(null);
    setTrialInvestigationId(null);
    setIsAddPlantOpen(
      false,
    );

    setIsAddEventOpen(
      false,
    );

    setIsAddHarvestOpen(
      false,
    );

    setIsAddRecipeOpen(
      false,
    );

    setIsAddGrowingPlaceOpen(
      false,
    );

    setIsAddIngredientOpen(
      false,
    );

    setIsAddProductOpen(
      false,
    );

    setHarvestEditorRecord(
      null,
    );

    setHarvestInitialPlantStoryIds(
      [],
    );

    setHarvestInitialPlantsLocked(
      false,
    );

    setPlanToRecord(
      null,
    );

    setSelectedPurchase(
      null,
    );
  }


  /* =======================================
     RESTORE JOURNEY STATE
  ======================================= */

  function restoreJourneyState(
    destination:
      SprigJourneyState,
  ) {
    closeTransientNavigationState();
    setCompostBatchId(destination.compostBatchId);

    setSelectedPlantId(
      destination
        .selectedPlantId,
    );

    setSelectedEventId(
      destination
        .selectedEventId,
    );

    setSelectedHarvestId(
      destination
        .selectedHarvestId,
    );

    setSelectedGrowingPlaceId(
      destination
        .selectedGrowingPlaceId,
    );

    setGrowingSection(
      destination
        .growingSection,
    );

    setGrowingSetupSection(
      destination
        .growingSetupSection,
    );

    setSelectedKnowledgeRecord(
      destination
        .selectedKnowledgeRecord
        ? {
            ...destination
              .selectedKnowledgeRecord,
          }
        : null,
    );

    setSelectedGardenTrialId(
      destination
        .selectedGardenTrialId,
    );
    setSelectedInvestigationId(destination.selectedInvestigationId);
    setSelectedGardenImport(destination.selectedGardenImport);
    setSelectedWeatherReadingId(destination.selectedWeatherReadingId);

    setLibraryRecordToOpen({
      ...destination
        .libraryRecordToOpen,
    });

    setLibraryViewToOpen(
      destination
        .libraryViewToOpen,
    );

    setComparisonPlantIds([
      ...destination
        .comparisonPlantIds,
    ]);

    setActiveSavedComparisonId(
      destination
        .activeSavedComparisonId,
    );

    setActivePage(
      destination
        .activePage,
    );
  }


  /* =======================================
     JOURNEY BACK
  ======================================= */

  function handleJourneyBack(
    fallbackPage:
      AppPage,
  ) {
    const previous =
      journeyHistory[
        journeyHistory.length -
        1
      ];


    if (
      !previous
    ) {
      closeTransientNavigationState();

      setSelectedPlantId(
        null,
      );

      setSelectedEventId(
        null,
      );

      setSelectedHarvestId(
        null,
      );

      setSelectedGrowingPlaceId(
        null,
      );

      setSelectedKnowledgeRecord(
        null,
      );

      setSelectedGardenTrialId(
        null,
      );
      setSelectedInvestigationId(null);
      setSelectedGardenImport(null);
      setSelectedWeatherReadingId(null);

      clearLibraryRecordDestination();

      setActivePage(
        fallbackPage,
      );


      scrollAfterNavigation(
        0,
      );

      return;
    }


    setJourneyHistory(
      history =>
        history.slice(
          0,
          -1,
        ),
    );


    restoreJourneyState(
      previous,
    );


    scrollAfterNavigation(
      previous.scrollY,
    );
  }


  /* =======================================
     MAIN NAVIGATION
  ======================================= */

  function openCompostBatch(id: string) {
    if (activePage !== 'compost') handleNavigate('compost');
    else if (compostBatchId !== id) rememberCurrentJourneyState();
    setCompostBatchId(id);
  }

  async function saveCompost(nextGarden: GardenData) {
    if (compostSavePending.current) return false;
    compostSavePending.current = true;
    try {
      if (!await saveGardenData(nextGarden)) return false;
      setGardenData(nextGarden);
      return true;
    } finally {
      compostSavePending.current = false;
    }
  }

  function compostApplications(target: { plantId?: string; bedId?: string }) {
    return <details className="compost-panel">
      <summary>Compost applications</summary>
      <CompostHistory garden={gardenData} openBatch={openCompostBatch} {...target} />
      <details><summary>Log compost application</summary>
        <CompostApplicationForm garden={gardenData} save={saveCompost} {...target} />
      </details>
    </details>;
  }

  function navigateToCompostOverview() {
    handleNavigate('compost');
    setCompostBatchId(null);
  }

  function openPlantingAdvice(placeId: string, following = false, topic?: 'pair' | 'soil', fromMap = false) {
    const parameters = new URLSearchParams({ place: placeId });
    if (following) parameters.set('next', 'yes');
    if (topic) parameters.set('topic', topic);
    if (fromMap) parameters.set('from', 'map');
    window.location.hash = 'sprig-when-to-sow?' + parameters.toString();
    handleNavigate('calendar');
  }

  function openWateringCheck(draft: WateringCheckDraft = {}) {
    handleNavigate('calendar');
    setWateringCheckDraft(draft);
  }

  function handleNavigate(
    page:
      AppPage,

    libraryView?:
      Exclude<
        SprigLibraryDestination,
        null
      >,
  ) {
    if (page !== activePage) setFirstSprigPlant(undefined);
    if (page !== 'calendar') setWateringCheckDraft(undefined);
    if (page !== 'ask-sprig' || activePage !== 'ask-sprig') setPlantingHelpQuestion('');
    if (page !== 'garden-trials' || activePage !== 'garden-trials') setPlantingTrialDraft(undefined);
    const hasOpenRecord =
      Boolean(
        (activePage === 'compost' && compostBatchId) ||
        selectedPlantId ||
        selectedEventId ||
        selectedHarvestId ||
        selectedGrowingPlaceId ||
        selectedKnowledgeRecord ||
        selectedGardenTrialId ||
        selectedInvestigationId ||
        selectedGardenImport ||
        selectedWeatherReadingId ||
        libraryRecordToOpen.recipeId ||
        libraryRecordToOpen.ingredientId ||
        libraryRecordToOpen.productId,
      );


    const requestedLibraryView =
      page ===
      'library'
        ? (
            libraryView ??
            'library'
          )
        : null;


    const currentLibraryView =
      activePage ===
      'library'
        ? (
            libraryViewToOpen ??
            'library'
          )
        : null;


    const isSameDestination =
      !hasOpenRecord &&
      activePage ===
        page &&
      (
        page !==
          'library' ||
        requestedLibraryView ===
          currentLibraryView
      );


    if (
      !isSameDestination
    ) {
      const current =
        getCurrentJourneyState();


      setJourneyHistory(
        history => [
          ...history,
          current,
        ],
      );
    }


    setSelectedPlantId(
      null,
    );

    setSelectedEventId(
      null,
    );

    setSelectedHarvestId(
      null,
    );

    setSelectedGrowingPlaceId(
      null,
    );

    setSelectedKnowledgeRecord(
      null,
    );

    setSelectedGardenTrialId(
      null,
    );

    clearLibraryRecordDestination();

    closeTransientNavigationState();


    /*
     * CANONICAL GROWING DESTINATIONS
     *
     * Growing is now the home for Growing
     * Places, Growing Setups, Ingredients
     * and Products.
     *
     * The optional destination tells Sprig
     * which part of Growing the gardener is
     * returning to.
     *
     * This keeps the global navigation rule:
     *
     * Back remembers the journey.
     * Home remembers where the record lives.
     */
    if (
      page ===
      'growing-places'
    ) {
      switch (
        libraryView
      ) {
        case 'ingredients':
          setGrowingSection(
            'ingredients',
          );

          setGrowingSetupSection(
            'overview',
          );

          break;


        case 'products':
          setGrowingSection(
            'products',
          );

          setGrowingSetupSection(
            'overview',
          );

          break;


        case 'growing-own-mix':
          setGrowingSection(
            'setups',
          );

          setGrowingSetupSection(
            'own-mix',
          );

          break;


        case 'growing-bought-mix':
          setGrowingSection(
            'setups',
          );

          setGrowingSetupSection(
            'bought-mix',
          );

          break;


        case 'growing-system':
          setGrowingSection(
            'setups',
          );

          setGrowingSetupSection(
            'growing-system',
          );

          break;


        case 'growing-ground-type':
          setGrowingSection(
            'setups',
          );

          setGrowingSetupSection(
            'ground-type',
          );

          break;


        case 'growing-recipes':
          setGrowingSection(
            'setups',
          );

          setGrowingSetupSection(
            'overview',
          );

          break;


        default:
          break;
      }
    }


    if (
      page !==
      'comparison'
    ) {
      setComparisonPlantIds(
        [],
      );

      setActiveSavedComparisonId(
        null,
      );
    }


    if (
      page ===
      'library'
    ) {
      setLibraryViewToOpen(
        libraryView ??
        'library',
      );
    }


    setActivePage(
      page,
    );
    setSelectedInvestigationId(null);
    setSelectedGardenImport(null);
    setSelectedWeatherReadingId(null);
    setInvestigationNoteId(null);
    setTrialInvestigationId(null);


    if (
      !isSameDestination
    ) {
      scrollAfterNavigation(
        0,
      );
    }
  }


  /* =======================================
     CLEAR LIBRARY RECORD DESTINATION
  ======================================= */

  function clearLibraryRecordDestination() {
    setLibraryRecordToOpen({
      recipeId:
        null,

      ingredientId:
        null,

      productId:
        null,
    });
  }


  /* =======================================
     PREPARE RECORD NAVIGATION
  ======================================= */

  function prepareForRecordNavigation() {
    setSelectedInvestigationId(null);
    setSelectedGardenImport(null);
    setSelectedWeatherReadingId(null);
    setInvestigationNoteId(null);
    setTrialInvestigationId(null);
    setSelectedPlantId(
      null,
    );

    setSelectedEventId(
      null,
    );

    setSelectedHarvestId(
      null,
    );

    setSelectedGrowingPlaceId(
      null,
    );

    setSelectedKnowledgeRecord(
      null,
    );

    setSelectedGardenTrialId(
      null,
    );

    clearLibraryRecordDestination();
  }


  function prepareForLibraryRecord() {
    setSelectedInvestigationId(null);
    setSelectedGardenImport(null);
    setSelectedWeatherReadingId(null);
    setSelectedPlantId(
      null,
    );

    setSelectedEventId(
      null,
    );

    setSelectedHarvestId(
      null,
    );

    setSelectedGrowingPlaceId(
      null,
    );

    setSelectedKnowledgeRecord(
      null,
    );

    setSelectedGardenTrialId(
      null,
    );
  }


  /* =======================================
     OPEN PLANT RECORD
  ======================================= */

  function handleOpenPlantRecord(
    plantId:
      string,
  ) {
    rememberCurrentJourneyState();

    prepareForRecordNavigation();

    setActivePage(
      'plants',
    );

    setSelectedPlantId(
      plantId,
    );
  }


  /* =======================================
     OPEN GROWING PLACE RECORD
  ======================================= */

  function handleOpenGrowingPlaceRecord(
    growingPlaceId:
      string,
  ) {
    rememberCurrentJourneyState();

    prepareForRecordNavigation();

    setActivePage(
      'growing-places',
    );

    setSelectedGrowingPlaceId(
      growingPlaceId,
    );
  }


  /* =======================================
     OPEN GROWING LIBRARY AREA
  ======================================= */

  function handleOpenGrowingLibrary(
    destination:
      Exclude<
        SprigLibraryDestination,
        null
      >,
  ) {
    rememberCurrentJourneyState();

    prepareForLibraryRecord();

    clearLibraryRecordDestination();

    closeTransientNavigationState();

    setLibraryViewToOpen(
      destination,
    );

    setActivePage(
      'library',
    );
  }


  /* =======================================
     OPEN JOURNAL RECORD
  ======================================= */

  function handleOpenJournalRecord(
    eventId:
      string,
  ) {
    rememberCurrentJourneyState();

    prepareForRecordNavigation();

    setActivePage(
      'journal',
    );

    setSelectedEventId(
      eventId,
    );
  }


  /* =======================================
     OPEN HARVEST RECORD
  ======================================= */

  function handleOpenHarvestRecord(harvestId: string, isQuickSave = false) {
    if (!isQuickSave) setSprigHarvestDismissed(harvestId);
    rememberCurrentJourneyState();

    prepareForRecordNavigation();

    setActivePage(
      'harvest',
    );

    setSelectedHarvestId(
      harvestId,
    );
  }


  /* =======================================
     OPEN PURCHASE RECORD
  ======================================= */

  function handleOpenPurchaseRecord(
    purchaseId:
      string,
  ) {
    const purchase =
      (
        gardenData
          .purchases ??
        []
      ).find(
        item =>
          item.id ===
          purchaseId,
      );


    if (
      !purchase
    ) {
      return;
    }


    setSelectedPurchase(
      purchase,
    );
  }


  /* =======================================
     OPEN GROWING SETUP RECORD
  ======================================= */

  function handleOpenGrowingRecipeRecord(
    recipeId:
      string,
  ) {
    const recipe =
      (
        gardenData
          .growingSetups ??
        []
      ).find(
        item =>
          item.id ===
          recipeId,
      );


    let destination:
      Exclude<
        SprigLibraryDestination,
        null
      > =
      'growing-recipes';


    if (
      recipe?.category ===
      'own-mix'
    ) {
      destination =
        'growing-own-mix';
    }


    if (
      recipe?.category ===
      'bought-mix'
    ) {
      destination =
        'growing-bought-mix';
    }


    if (
      recipe?.category ===
      'growing-system'
    ) {
      destination =
        'growing-system';
    }


    if (
      recipe?.category ===
      'ground-type'
    ) {
      destination =
        'growing-ground-type';
    }


    rememberCurrentJourneyState();

    prepareForLibraryRecord();


    setLibraryRecordToOpen({
      recipeId,

      ingredientId:
        null,

      productId:
        null,
    });


    setLibraryViewToOpen(
      destination,
    );

    setActivePage(
      'library',
    );
  }


  /* =======================================
     OPEN INGREDIENT RECORD
  ======================================= */

  function handleOpenIngredientRecord(
    ingredientId:
      string,
  ) {
    rememberCurrentJourneyState();

    prepareForLibraryRecord();


    setLibraryRecordToOpen({
      recipeId:
        null,

      ingredientId,

      productId:
        null,
    });


    setLibraryViewToOpen(
      'ingredients',
    );

    setActivePage(
      'library',
    );
  }


  /* =======================================
     OPEN PRODUCT RECORD
  ======================================= */

  function handleOpenProductRecord(
    productId:
      string,
  ) {
    rememberCurrentJourneyState();

    prepareForLibraryRecord();


    setLibraryRecordToOpen({
      recipeId:
        null,

      ingredientId:
        null,

      productId,
    });


    setLibraryViewToOpen(
      'products',
    );

    setActivePage(
      'library',
    );
  }


  /* =======================================
     OPEN COMPARISON RECORD
  ======================================= */

  function handleOpenComparisonRecord(
    comparisonId:
      string,
  ) {
    const comparison =
      (
        gardenData
          .savedComparisons ??
        []
      ).find(
        item =>
          item.id ===
          comparisonId,
      );


    if (
      !comparison
    ) {
      return;
    }


    rememberCurrentJourneyState();

    prepareForRecordNavigation();


    const plantIds =
      comparison.items
        .filter(
          item =>
            item.recordType ===
            'plant-story',
        )
        .map(
          item =>
            item.recordId,
        );


    setComparisonPlantIds(
      plantIds,
    );

    setActiveSavedComparisonId(
      comparison.id,
    );

    setActivePage(
      'comparison',
    );
  }


  /* =======================================
     TRIAL DATA
  ======================================= */

  function handleGardenTrialDataChange(
    updatedGardenData:
      GardenData,
  ) {
    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     GALLERY DATA
  ======================================= */

  function handleGardenGalleryDataChange(
    updatedGardenData:
      GardenData,
  ) {
    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     OPEN CALENDAR PLAN
  ======================================= */

  function handleOpenCalendarPlanRecord(
    planId:
      string,

    date:
      string,
  ) {
    rememberCurrentJourneyState();

    prepareForRecordNavigation();

    setCalendarDateToOpen(
      date,
    );

    setCalendarPlanIdToOpen(
      planId,
    );

    setActivePage(
      'calendar',
    );
  }


  /* =======================================
     OPEN GARDEN TRIAL
  ======================================= */

  function handleOpenGardenTrialRecord(
    trialId:
      string,
  ) {
    const trial =
      (
        gardenData
          .gardenTrials ??
        []
      ).find(
        item =>
          item.id ===
          trialId,
      );


    if (
      !trial
    ) {
      return;
    }


    rememberCurrentJourneyState();

    prepareForRecordNavigation();

    setSelectedGardenTrialId(
      trialId,
    );

    setActivePage(
      'garden-trials',
    );
  }

  function handleSaveInvestigation(record: GardenInvestigation) {
    const current = gardenData.gardenInvestigations ?? [];
    const gardenInvestigations = current.some(item => item.id === record.id)
      ? current.map(item => item.id === record.id ? record : item)
      : [...current, record];
    handleGardenKnowledgeDataChange({ ...gardenData, gardenInvestigations });
  }

  function handleDeleteInvestigation(id: string) {
    const gardenInvestigations = (gardenData.gardenInvestigations ?? []).filter(item => item.id !== id);
    const gardenTrials = (gardenData.gardenTrials ?? []).map(trial => ({
      ...trial,
      relationships: trial.relationships?.filter(link => link.targetType !== 'investigation' || link.targetId !== id),
    }));
    handleGardenKnowledgeDataChange({ ...gardenData, gardenInvestigations, gardenTrials });
    handleSelectInvestigation(null);
  }

  function handleSelectGardenImport(batchId: string | null, itemId?: string) {
    if (selectedGardenImport?.batchId !== batchId) scrollAfterNavigation(0);
    setSelectedGardenImport(batchId ? { batchId, itemId } : null);
  }

  function handleSelectWeatherReading(id: string | null) {
    setSelectedWeatherReadingId(id);
    scrollAfterNavigation(0);
  }

  function handleOpenWeatherReading(id: string) {
    if (!gardenData.weatherReadings?.some(reading => reading.id === id)) return;
    rememberCurrentJourneyState();
    prepareForRecordNavigation();
    setSelectedWeatherReadingId(id);
    setActivePage('weather');
  }

  function handleSaveWeatherReadings(weatherReadings: GardenWeatherReading[]) {
    handleGardenKnowledgeDataChange({ ...gardenData, weatherReadings });
  }

  function handleSaveWeatherHistory(days: HistoricalWeatherDay[]): number {
    const previous = gardenData.weatherReadings ?? [];
    const next = addHistoricalWeather(previous, days);
    if (next.length > previous.length) handleSaveWeatherReadings(next);
    return next.length - previous.length;
  }

  function handleOpenImportSource(source: GardenImportSource) {
    if (!hasGardenImportSource(gardenData, source)) return;
    rememberCurrentJourneyState();
    prepareForRecordNavigation();
    setSelectedGardenImport(source);
    setActivePage('garden-imports');
  }

  function handleSelectInvestigation(id: string | null) {
    setSelectedInvestigationId(id);
    setInvestigationNoteId(null);
    scrollAfterNavigation(0);
  }

  function handleOpenInvestigation(id: string) {
    if (!(gardenData.gardenInvestigations ?? []).some(item => item.id === id)) return;
    rememberCurrentJourneyState();
    prepareForRecordNavigation();
    setSelectedInvestigationId(id);
    setActivePage('investigations');
  }

  function handleStartNoteInvestigation(noteId: string) {
    rememberCurrentJourneyState();
    prepareForRecordNavigation();
    setInvestigationNoteId(noteId);
    setActivePage('investigations');
  }

  function handleDraftInvestigationTrial(id: string) {
    rememberCurrentJourneyState();
    prepareForRecordNavigation();
    setTrialObservationId(undefined);
    setTrialInvestigationId(id);
    setActivePage('garden-trials');
  }

  function handleDraftObservationTrial(id: string) {
    rememberCurrentJourneyState();
    prepareForRecordNavigation();
    setTrialInvestigationId(null);
    setTrialObservationId(id);
    setActivePage('garden-trials');
  }


  /* =======================================
     KNOWLEDGE DATA
  ======================================= */

  function handleGardenKnowledgeDataChange(
    updatedGardenData:
      GardenData,
  ) {
    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     OPEN KNOWLEDGE RECORD
  ======================================= */

  function handleOpenKnowledgeRecord(
    sourceType:
      SprigKnowledgeRecordType,

    recordId:
      string,
  ) {
    rememberCurrentJourneyState();

    prepareForRecordNavigation();


    setSelectedKnowledgeRecord({
      sourceType,

      recordId,
    });


    if (
      sourceType ===
      'garden-note'
    ) {
      setActivePage(
        'garden-notes',
      );

      return;
    }


    if (
      sourceType ===
      'plant-reference'
    ) {
      setActivePage(
        'plant-reference',
      );

      return;
    }


    setActivePage(
      'saved-sources',
    );
  }


  /* =======================================
     OPEN KNOWLEDGE RELATIONSHIP
  ======================================= */

  function handleOpenKnowledgeRelationship(
    targetType:
      KnowledgeRelationshipTargetType,

    targetId:
      string,
  ) {
    switch (
      targetType
    ) {
      case 'plant-story':
        handleOpenPlantRecord(
          targetId,
        );
        return;

      case 'garden-event':
        handleOpenJournalRecord(
          targetId,
        );
        return;

      case 'harvest':
        handleOpenHarvestRecord(
          targetId,
        );
        return;

      case 'growing-place':
        handleOpenGrowingPlaceRecord(
          targetId,
        );
        return;

      case 'growing-setup':
        handleOpenGrowingRecipeRecord(
          targetId,
        );
        return;

      case 'ingredient':
        handleOpenIngredientRecord(
          targetId,
        );
        return;

      case 'product':
        handleOpenProductRecord(
          targetId,
        );
        return;

      case 'purchase':
        handleOpenPurchaseRecord(
          targetId,
        );
        return;

      case 'comparison':
        handleOpenComparisonRecord(
          targetId,
        );
        return;

      case 'garden-trial':
        handleOpenGardenTrialRecord(
          targetId,
        );
        return;

      case 'investigation':
        handleOpenInvestigation(targetId);
        return;

      case 'weather-reading':
        handleOpenWeatherReading(targetId);
        return;

      case 'garden-note':
      case 'plant-reference':
      case 'saved-source':
        handleOpenKnowledgeRecord(
          targetType,
          targetId,
        );
        return;

      case 'plan': {
        const plan =
          (
            gardenData
              .plans ??
            []
          ).find(
            item =>
              item.id ===
              targetId,
          );


        if (
          !plan
        ) {
          return;
        }


        rememberCurrentJourneyState();

        prepareForRecordNavigation();

        setCalendarDateToOpen(
          plan.date,
        );

        setCalendarPlanIdToOpen(
          plan.id,
        );

        setActivePage(
          'calendar',
        );

        return;
      }

      default:
        return;
    }
  }


  /* =======================================
     GLOBAL SEARCH RESULT
  ======================================= */

  function handleOpenGlobalSearchResult(
    item:
      GlobalSearchItem,
  ) {
    switch (
      item.sourceType
    ) {
      case 'plant-story':
        handleOpenPlantRecord(
          item.sourceId,
        );
        return;

      case 'garden-event':
        handleOpenJournalRecord(
          item.sourceId,
        );
        return;

      case 'harvest':
        handleOpenHarvestRecord(
          item.sourceId,
        );
        return;

      case 'growing-place':
        handleOpenGrowingPlaceRecord(
          item.sourceId,
        );
        return;

      case 'growing-setup':
        handleOpenGrowingRecipeRecord(
          item.sourceId,
        );
        return;

      case 'ingredient':
        handleOpenIngredientRecord(
          item.sourceId,
        );
        return;

      case 'product':
        handleOpenProductRecord(
          item.sourceId,
        );
        return;

      case 'purchase':
        handleOpenPurchaseRecord(
          item.sourceId,
        );
        return;

      case 'investigation':
        handleOpenInvestigation(item.sourceId);
        return;

      case 'weather-reading':
        handleOpenWeatherReading(item.sourceId);
        return;

      case 'garden-note':
        handleOpenKnowledgeRecord(
          'garden-note',
          item.sourceId,
        );
        return;

      case 'plant-reference':
        handleOpenKnowledgeRecord(
          'plant-reference',
          item.sourceId,
        );
        return;

      case 'saved-source':
        handleOpenKnowledgeRecord(
          'saved-source',
          item.sourceId,
        );
        return;

      case 'garden-trial':
        handleOpenGardenTrialRecord(
          item.sourceId,
        );
        return;

      case 'comparison':
        handleOpenComparisonRecord(
          item.sourceId,
        );
        return;

      case 'plan': {
        const actualPlan =
          (
            gardenData
              .plans ??
            []
          ).find(
            planItem =>
              planItem.id ===
              item.sourceId,
          );


        if (
          !actualPlan
        ) {
          return;
        }


        const resultLinks =
          item.planResultLinks ??
          actualPlan.results ??
          [];


        if (
          actualPlan.status ===
            'recorded' &&
          resultLinks.length ===
            1
        ) {
          const result =
            resultLinks[0];


          switch (
            result.recordType
          ) {
            case 'plant-story':
              handleOpenPlantRecord(
                result.recordId,
              );
              return;

            case 'garden-event':
              handleOpenJournalRecord(
                result.recordId,
              );
              return;

            case 'harvest':
              handleOpenHarvestRecord(
                result.recordId,
              );
              return;

            case 'purchase':
              handleOpenPurchaseRecord(
                result.recordId,
              );
              return;
          }
        }


        rememberCurrentJourneyState();

        prepareForRecordNavigation();

        setCalendarDateToOpen(
          actualPlan.date,
        );

        setCalendarPlanIdToOpen(
          actualPlan.id,
        );

        setActivePage(
          'calendar',
        );

        return;
      }
    }
  }


  /* =======================================
     ADD PLANT
  ======================================= */

  function handleAddPlant(
    newPlant:
      PlantStory,
    observationId?: string,
  ) {
    const firstPlantPage = !gardenData.plantStories.length && (activePage === 'gate' || activePage === 'plants')
      ? activePage
      : undefined;
    const updatedGardenData = {
      ...gardenData,
      gardenNotes: gardenData.gardenNotes?.map(note => note.id === observationId
        ? { ...note, relationships: [...(note.relationships ?? []), {
          targetType: 'plant-story' as const, targetId: newPlant.id, label: newPlant.displayName,
        }] }
        : note),

      plantStories: [
        ...gardenData
          .plantStories,

        newPlant,
      ],
    };


    setGardenData(
      updatedGardenData,
    );

    void saveGardenData(updatedGardenData).then(saved => {
      if (!saved || !firstPlantPage) return;
      try {
        const key = 'gom-sprig-first-story-celebrated';
        if (localStorage.getItem(key) === '1') return;
        localStorage.setItem(key, '1');
      } catch { /* A successful save can still be celebrated during this session. */ }
      setFirstSprigPlant({ id: newPlant.id, page: firstPlantPage });
    });

    setIsAddPlantOpen(
      false,
    );
  }


  function renderFirstSprigPlant(page: 'gate' | 'plants') {
    if (firstSprigPlant?.page !== page || isAddPlantOpen) return undefined;
    const story = gardenData.plantStories.find(plant => plant.id === firstSprigPlant.id);
    if (!story || story.isArchived) return undefined;
    return <SprigMoment mood="celebrate"
      line={gardenerNickname
        ? gardenerNickname + ', your first Plant Story is saved! You can pop in a photo or note whenever you like.'
        : 'Your first Plant Story is saved! You can pop in a photo or note whenever you like.'}
      onDismiss={() => setFirstSprigPlant(undefined)}
      action={{ label: 'See your Plant Story', onClick: () => {
        setFirstSprigPlant(undefined);
        handleOpenPlantRecord(story.id);
      } }} />;
  }


  function handleStartLineageTrial(
    lineageEventId: string,
    plantStoryIds: string[],
  ) {
    const lineageEvent = (
      gardenData.plantStoryLineageEvents ??
      []
    ).find(event => event.id === lineageEventId);

    const sourcePlant = lineageEvent
      ? gardenData.plantStories.find(
          plant => plant.id === lineageEvent.sourcePlantStoryId,
        )
      : undefined;

    const trialId = `garden-trial-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    const startDate = lineageEvent?.date ?? createdAt.slice(0, 10);
    const trial: GardenTrial = {
      id: trialId,
      title: `${sourcePlant?.displayName ?? 'Shared batch'} comparison`,
      startDate,
      status: 'active',
      purpose: 'Compare Plant Stories that share the same beginning.',
      whatShouldStayComparable:
        'These Plant Stories share the same history before they were separated.',
      lineageEventId,
      comparisonGroups: plantStoryIds.map((plantStoryId, index) => {
        const plant = gardenData.plantStories.find(
          item => item.id === plantStoryId,
        );

        return {
          id: `trial-group-${crypto.randomUUID()}`,
          label: plant?.displayName ?? `Group ${index + 1}`,
          role: index === 0 ? 'baseline' : 'changed',
          plantStoryIds: [plantStoryId],
        };
      }),
      relationships: plantStoryIds.map(plantStoryId => {
        const plant = gardenData.plantStories.find(
          item => item.id === plantStoryId,
        );

        return {
          targetType: 'plant-story' as const,
          targetId: plantStoryId,
          label: plant?.displayName ?? 'Plant Story',
          createdAt,
        };
      }),
      observations: [],
      createdAt,
    };

    const updatedGardenData = {
      ...gardenData,
      gardenTrials: [
        ...(gardenData.gardenTrials ?? []),
        trial,
      ],
    };

    rememberCurrentJourneyState();
    prepareForRecordNavigation();
    setGardenData(updatedGardenData);
    saveGardenData(updatedGardenData);
    setSelectedPlantId(null);
    setSelectedGardenTrialId(trialId);
    setActivePage('garden-trials');
  }


  function handleAddPlantWithSplit(
    parentPlant: PlantStory,
    request: PlantStorySplitRequest,
  ): string | undefined {
    try {
      const gardenWithParent = {
        ...gardenData,
        plantStories: [
          ...gardenData.plantStories,
          parentPlant,
        ],
      };

      const result = splitPlantStory(
        gardenWithParent,
        request,
      );

      setGardenData(
        result.gardenData,
      );

      saveGardenData(
        result.gardenData,
      );

      setIsAddPlantOpen(
        false,
      );

      setSelectedPlantId(
        result.descendants[0]?.id ??
        parentPlant.id,
      );

      return undefined;
    } catch (error) {
      return error instanceof Error
        ? error.message
        : 'Sprig could not save this shared batch.';
    }
  }


  /* =======================================
     OPEN PLAN AS REAL RECORD
  ======================================= */

  function handleRecordGardenPlan(
    plan:
      GardenPlan,
  ) {
    if (
      plan.status !==
      'planned'
    ) {
      return;
    }


    setSelectedPlantId(
      null,
    );

    setSelectedEventId(
      null,
    );

    setSelectedHarvestId(
      null,
    );

    setSelectedGrowingPlaceId(
      null,
    );

    setHarvestEditorRecord(
      null,
    );

    setHarvestInitialPlantStoryIds(
      [],
    );

    setHarvestInitialPlantsLocked(
      false,
    );

    setPlanToRecord(
      plan,
    );


    switch (
      plan.kind
    ) {
      case 'sow':
      case 'plant':
        setIsAddPlantOpen(
          true,
        );
        return;


      case 'plant-out': {
        const hasExistingPlants =
          (
            plan.plantStoryIds ??
            []
          ).length >
          0;


        const hasPlannedPlant =
          Boolean(
            plan.plannedPlant,
          );


        if (
          !hasExistingPlants &&
          hasPlannedPlant
        ) {
          setIsAddPlantOpen(
            true,
          );

          return;
        }


        setIsAddEventOpen(
          true,
        );

        return;
      }


      case 'move':
      case 'feed':
      case 'treat':
      case 'garden-task':
      case 'other':
        setIsAddEventOpen(
          true,
        );

        return;


      case 'harvest':
        setHarvestInitialPlantStoryIds([
          ...(
            plan.plantStoryIds ??
            []
          ),
        ]);

        setHarvestInitialPlantsLocked(
          false,
        );

        setIsAddHarvestOpen(
          true,
        );

        return;


      case 'buy':
        return;


      default:
        setPlanToRecord(
          null,
        );
    }
  }


  /* =======================================
     PLAN RESULT HELPER
  ======================================= */

  function getRecordedPlan(
    sourcePlan:
      GardenPlan,

    recordType:
      | 'plant-story'
      | 'garden-event'
      | 'harvest'
      | 'purchase',

    recordId:
      string,

    recordedAt:
      string,
  ):
    GardenPlan {
    const existingResults =
      sourcePlan.results ??
      [];


    const alreadyLinked =
      existingResults.some(
        result =>
          result.recordType ===
            recordType &&
          result.recordId ===
            recordId,
      );


    return {
      ...sourcePlan,

      status:
        'recorded',

      results:
        alreadyLinked
          ? existingResults
          : [
              ...existingResults,

              {
                recordType,
                recordId,
                recordedAt,
              },
            ],

      updatedAt:
        recordedAt,
    };
  }


  function replaceRecordedPlan(
    plans:
      GardenPlan[],

    recordedPlan:
      GardenPlan,
  ):
    GardenPlan[] {
    return plans.map(
      plan =>
        plan.id ===
        recordedPlan.id
          ? recordedPlan
          : plan,
    );
  }


  /* =======================================
     SAVE PLANT FROM PLAN
  ======================================= */

  function handleAddPlantFromPlan(
    newPlant:
      PlantStory,
  ) {
    const sourcePlan =
      planToRecord;


    if (
      !sourcePlan
    ) {
      handleAddPlant(
        newPlant,
      );

      return;
    }


    const now =
      new Date()
        .toISOString();


    const recordedPlan =
      getRecordedPlan(
        sourcePlan,
        'plant-story',
        newPlant.id,
        now,
      );


    const updatedGardenData = {
      ...gardenData,

      plantStories: [
        ...gardenData
          .plantStories,

        sourcePlan.referencePlantStoryId
          ? { ...newPlant, basedOnPlantStoryId: sourcePlan.referencePlantStoryId }
          : newPlant,
      ],

      plans:
        replaceRecordedPlan(
          gardenData.plans ??
          [],
          recordedPlan,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );

    setPlanToRecord(
      null,
    );

    setIsAddPlantOpen(
      false,
    );

    handleOpenPlantRecord(
      newPlant.id,
    );
  }


  /* =======================================
     CLOSE PLAN → PLANT BRIDGE
  ======================================= */

  function handleClosePlanPlantEditor() {
    setIsAddPlantOpen(
      false,
    );

    setPlanToRecord(
      null,
    );
  }


  /* =======================================
     ADD GROWING PLACE
  ======================================= */

  function handleAddGrowingPlace(
    newPlace:
      GrowingPlace,
  ) {
    const updatedGardenData = {
      ...gardenData,

      growingPlaces: [
        ...gardenData
          .growingPlaces,

        newPlace,
      ],
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );

    setGrowingPlaceToEdit(
      null,
    );
  }


  /* =======================================
     UPDATE GROWING PLACE
  ======================================= */

  function handleUpdateGrowingPlace(
    updatedPlace:
      GrowingPlace,
    newStories: PlantStory[] = [],
  ) {
    const updatedGardenData = {
      ...gardenData,
      plantStories: [...newStories, ...gardenData.plantStories],

      growingPlaces:
        gardenData
          .growingPlaces
          .map(
            place =>
              place.id ===
              updatedPlace.id
                ? updatedPlace
                : place,
          ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );

    setGrowingPlaceToEdit(
      null,
    );
  }


  /* =======================================
     DELETE GROWING PLACE
  ======================================= */

  function handleDeleteGrowingPlace(
    growingPlaceId:
      string,
  ) {
    const place =
      gardenData
        .growingPlaces
        .find(
          item =>
            item.id ===
            growingPlaceId,
        );


    if (
      !place
    ) {
      return;
    }


    const linkedPlants =
      gardenData
        .plantStories
        .filter(
          plant =>
            plant.currentGrowingPlaceId ===
              growingPlaceId ||
            plant.previousGrowingPlaceIds
              ?.includes(
                growingPlaceId,
              ) ||
            plant.growingHistory
              ?.some(
                history =>
                  history.growingPlaceId ===
                  growingPlaceId,
              ),
        );


    const linkedEvents =
      gardenData
        .events
        .filter(
          event =>
            event.growingPlaceIds
              ?.includes(
                growingPlaceId,
              ),
        );


    const relationshipCount =
      linkedPlants.length +
      linkedEvents.length;


    if (
      relationshipCount >
      0
    ) {
      const plantText =
        linkedPlants.length ===
        1
          ? '1 Plant Story'
          : `${linkedPlants.length} Plant Stories`;


      const eventText =
        linkedEvents.length ===
        1
          ? '1 Journal page'
          : `${linkedEvents.length} Journal pages`;


      const relationships =
        [
          linkedPlants.length >
          0
            ? plantText
            : null,

          linkedEvents.length >
          0
            ? eventText
            : null,
        ]
          .filter(
            Boolean,
          )
          .join(
            ' and ',
          );


      window.alert(
        `${place.name} cannot be deleted yet because it is still remembered by ${relationships}.\n\n${linkedPlants.length ? 'Plant Stories: ' + linkedPlants.map(plant => plant.displayName).join(', ') + '.\n' : ''}If a past placement is wrong, open the Plant Story and use Correct past placement in Growing Journey. Edit any current places or linked Journal entries separately. To hide a place without deleting it, use Remove from map only.`,
      );

      return;
    }


    const confirmed =
      window.confirm(
        `Delete ${place.name}?\n\nThis removes the Growing Place itself. This cannot be undone.`,
      );


    if (
      !confirmed
    ) {
      return;
    }


    const updatedGardenData = {
      ...gardenData,

      growingPlaces:
        gardenData
          .growingPlaces
          .filter(
            item =>
              item.id !==
              growingPlaceId,
          ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );

    setSelectedGrowingPlaceId(
      null,
    );

    setGrowingPlaceToEdit(
      null,
    );

    handleNavigate(
      'growing-places',
    );
  }

    /* =======================================
     ADD GROWING SETUP
  ======================================= */

  function handleAddRecipe(
    newRecipe:
      GrowingSetup,
  ) {
    const existing =
      gardenData
        .growingSetups ??
      [];


    if (
      existing.some(
        recipe =>
          recipe.id ===
          newRecipe.id,
      )
    ) {
      setIsAddRecipeOpen(
        false,
      );

      return;
    }


    const updatedGardenData = {
      ...gardenData,

      growingSetups: [
        ...existing,

        newRecipe,
      ],
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );

    setIsAddRecipeOpen(
      false,
    );
  }


  /* =======================================
     UPDATE GROWING SETUP
  ======================================= */

  function handleUpdateRecipe(
    updatedRecipe:
      GrowingSetup,
  ) {
    const updatedGardenData = {
      ...gardenData,

      growingSetups:
        (
          gardenData
            .growingSetups ??
          []
        ).map(
          recipe =>
            recipe.id ===
            updatedRecipe.id
              ? updatedRecipe
              : recipe,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     DELETE GROWING SETUP
  ======================================= */

  function handleDeleteRecipe(
    recipeId:
      string,
  ): boolean {
    const linkedPlantCount =
      gardenData.plantStories.filter(
        plant =>
          (plant.startingGrowingSetupIds
            ?.includes(recipeId) ??
            false) ||
          (plant.currentGrowingSetupIds
            ?.includes(recipeId) ??
            false) ||
          (plant.previousGrowingSetupIdsV2
            ?.includes(recipeId) ??
            false) ||
          (plant.growingHistory?.some(
            entry =>
              (entry.growingSetupIds
                ?.includes(recipeId) ??
                false) ||
              entry.growingSetupId ===
                recipeId,
          ) ?? false) ||
          plant.currentGrowingSetupId ===
            recipeId ||
          (plant.previousGrowingSetupIds
            ?.includes(recipeId) ??
            false),
      ).length;

    const linkedRecipeCount =
      (gardenData.growingSetups ?? []).filter(
        recipe =>
          recipe.id !== recipeId &&
          (recipe.recipeComponents?.some(
            component =>
              component.sourceType ===
                'growing-setup' &&
              component.sourceId ===
                recipeId,
          ) ?? false),
      ).length;

    const linkedPurchaseCount =
      (gardenData.purchases ?? []).filter(
        purchase =>
          purchase.itemType ===
            'growing-setup' &&
          purchase.itemId === recipeId,
      ).length;

    const relationshipCount =
      linkedPlantCount +
      linkedRecipeCount +
      linkedPurchaseCount;

    if (relationshipCount > 0) {
      window.alert(
        `Sprig can't permanently delete this starting setup because it is still connected to ${relationshipCount} ${
          relationshipCount === 1
            ? 'garden record'
            : 'garden records'
        }. Rename it instead so those connections remain intact.`,
      );
      return false;
    }

    const updatedGardenData = {
      ...gardenData,

      growingSetups:
        (
          gardenData
            .growingSetups ??
          []
        ).filter(
          recipe =>
            recipe.id !==
            recipeId,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );

    return true;
  }


  /* =======================================
     ADD INGREDIENT
  ======================================= */

  function handleAddIngredient(
    newIngredient:
      Ingredient,
  ) {
    const existing =
      gardenData
        .ingredients ??
      [];


    if (
      existing.some(
        ingredient =>
          ingredient.id ===
          newIngredient.id,
      )
    ) {
      return;
    }


    const updatedGardenData = {
      ...gardenData,

      ingredients: [
        ...existing,

        newIngredient,
      ],
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     UPDATE INGREDIENT
  ======================================= */

  function handleUpdateIngredient(
    updatedIngredient:
      Ingredient,
  ) {
    const updatedGardenData = {
      ...gardenData,

      ingredients:
        (
          gardenData
            .ingredients ??
          []
        ).map(
          ingredient =>
            ingredient.id ===
            updatedIngredient.id
              ? updatedIngredient
              : ingredient,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     DELETE INGREDIENT
  ======================================= */

  function handleDeleteIngredient(
    ingredientId:
      string,
  ) {
    const updatedGardenData = {
      ...gardenData,

      ingredients:
        (
          gardenData
            .ingredients ??
          []
        ).filter(
          ingredient =>
            ingredient.id !==
            ingredientId,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     ADD PRODUCT
  ======================================= */

  function handleAddProduct(
    newProduct:
      GardenProduct,
  ) {
    setGardenData(
      current => {
        const existing =
          current.products ??
          [];


        if (
          existing.some(
            product =>
              product.id ===
              newProduct.id,
          )
        ) {
          return current;
        }


        const updated = {
          ...current,

          products: [
            ...existing,
            newProduct,
          ],
        };


        saveGardenData(
          updated,
        );


        return updated;
      },
    );
  }


  /* =======================================
     UPDATE PRODUCT
  ======================================= */

  function handleUpdateProduct(
    updatedProduct:
      GardenProduct,
  ) {
    const updatedGardenData = {
      ...gardenData,

      products:
        (
          gardenData.products ??
          []
        ).map(
          product =>
            product.id ===
            updatedProduct.id
              ? updatedProduct
              : product,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     DELETE PRODUCT
  ======================================= */

  function handleDeleteProduct(
    productId:
      string,
  ) {
    const updatedGardenData = {
      ...gardenData,

      products:
        (
          gardenData.products ??
          []
        ).filter(
          product =>
            product.id !==
            productId,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     ADD PURCHASE
  ======================================= */

  function handleAddPurchase(
    newPurchase:
      PurchaseRecord,
  ) {
    setGardenData(
      current => {
        const existing =
          current.purchases ??
          [];


        if (
          existing.some(
            purchase =>
              purchase.id ===
              newPurchase.id,
          )
        ) {
          return current;
        }


        const updated = {
          ...current,

          purchases: [
            ...existing,
            newPurchase,
          ],
        };


        saveGardenData(
          updated,
        );


        return updated;
      },
    );
  }


  /* =======================================
     ADD PURCHASE FROM PLAN
  ======================================= */

  function handleAddPurchaseFromPlan(
    newPurchase:
      PurchaseRecord,
  ) {
    const sourcePlan =
      planToRecord;


    if (
      !sourcePlan
    ) {
      handleAddPurchase(
        newPurchase,
      );

      return;
    }


    const now =
      new Date()
        .toISOString();


    const recordedPlan =
      getRecordedPlan(
        sourcePlan,
        'purchase',
        newPurchase.id,
        now,
      );


    const updatedGardenData = {
      ...gardenData,

      purchases: [
        ...(
          gardenData
            .purchases ??
          []
        ),

        newPurchase,
      ],

      plans:
        replaceRecordedPlan(
          gardenData.plans ??
          [],
          recordedPlan,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );

    setPlanToRecord(
      null,
    );
  }


  /* =======================================
     BUY PLAN ITEM NAME
  ======================================= */

  function getBuyPlanItemName(
    plan:
      GardenPlan,
  ):
    string {
    return (
      plan.title
        .trim()
        .replace(
          /^buy\s+/i,
          '',
        )
        .trim() ||
      'Garden purchase'
    );
  }


  /* =======================================
     UPDATE PURCHASE
  ======================================= */

  function handleUpdatePurchase(
    updatedPurchase:
      PurchaseRecord,
  ) {
    const updatedGardenData = {
      ...gardenData,

      purchases:
        (
          gardenData.purchases ??
          []
        ).map(
          purchase =>
            purchase.id ===
            updatedPurchase.id
              ? updatedPurchase
              : purchase,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     SAVE PLANT COMPARISON
  ======================================= */

  function handleSavePlantComparison(
    name:
      string,

    plantStoryIds:
      string[],
  ) {
    const now =
      new Date()
        .toISOString();


    const comparisonItems =
      plantStoryIds.map(
        plantStoryId => ({
          recordType:
            'plant-story' as const,

          recordId:
            plantStoryId,
        }),
      );


    if (
      activeSavedComparisonId
    ) {
      const updatedGardenData = {
        ...gardenData,

        savedComparisons:
          (
            gardenData
              .savedComparisons ??
            []
          ).map(
            comparison =>
              comparison.id ===
              activeSavedComparisonId
                ? {
                    ...comparison,

                    name:
                      name.trim(),

                    items:
                      comparisonItems,

                    updatedAt:
                      now,
                  }
                : comparison,
          ),
      };


      setGardenData(
        updatedGardenData,
      );

      saveGardenData(
        updatedGardenData,
      );

      return;
    }


    const newComparison:
      SavedComparison = {
        id:
          crypto.randomUUID(),

        name:
          name.trim(),

        items:
          comparisonItems,

        createdAt:
          now,
      };


    const updatedGardenData = {
      ...gardenData,

      savedComparisons: [
        ...(
          gardenData
            .savedComparisons ??
          []
        ),

        newComparison,
      ],
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );

    setActiveSavedComparisonId(
      newComparison.id,
    );
  }


   /* =======================================
     EVENT → PLANT GROWING STATE

     Garden Events own the historical fact.
     Plant Stories retain the current state
     and dated growing-history chapters.
  ======================================= */

  function getPlantGrowingSetupIds(
    plant:
      PlantStory,
  ): string[] {
    return Array.from(
      new Set(
        [
          ...(
            plant
              .currentGrowingSetupIds ??
            []
          ),

          plant
            .currentGrowingSetupId,
        ].filter(
          (
            id,
          ): id is string =>
            Boolean(
              id,
            ),
        ),
      ),
    );
  }


  function applyGrowingEventToPlant(
    plant:
      PlantStory,

    event:
      GardenEvent,
  ): PlantStory {
    if (
      !event
        .plantStoryIds
        .includes(
          plant.id,
        )
    ) {
      return plant;
    }


    const isMoved =
      event.type ===
        'moved' ||
      event.activityTypes
        ?.includes(
          'moved',
        );


    const isTransplanted =
      event.type ===
        'transplanted' ||
      event.activityTypes
        ?.includes(
          'transplanted',
        );


    if (
      !isMoved &&
      !isTransplanted
    ) {
      return plant;
    }


    /*
     * New shared Moments can carry a separate
     * before → after transition for every
     * affected Plant Story.
     *
     * Older Moments do not have this array,
     * so the original singular event fields
     * remain the compatibility fallback.
     */
    const plantTransition =
      event
        .plantGrowingTransitions
        ?.find(
          transition =>
            transition
              .plantStoryId ===
            plant.id,
        );


    const changesPlace =
      Boolean(
        isMoved,
      ) ||
      (
        Boolean(
          isTransplanted,
        ) &&
        (
          event.growingChange ===
            'growing-place' ||
          event.growingChange ===
            'both'
        )
      );


    const changesSetup =
      Boolean(
        isTransplanted,
      ) &&
      (
        event.growingChange ===
          'growing-setup' ||
        event.growingChange ===
          'both'
      );


    const nextPlaceId =
      changesPlace
        ? (
            plantTransition
              ?.toGrowingPlaceId ??
            event
              .toGrowingPlaceId
          )
        : plant
            .currentGrowingPlaceId;


    const currentSetupIds =
      getPlantGrowingSetupIds(
        plant,
      );


    const nextSetupIds =
      changesSetup
        ? [
            ...(
              plantTransition
                ?.toGrowingSetupIds ??
              event
                .toGrowingSetupIds ??
              []
            ),
          ]
        : currentSetupIds;


    const placeActuallyChanged =
      changesPlace &&
      nextPlaceId !==
        plant
          .currentGrowingPlaceId;


    const setupActuallyChanged =
      changesSetup &&
      (
        nextSetupIds.length !==
          currentSetupIds.length ||
        nextSetupIds.some(
          id =>
            !currentSetupIds.includes(
              id,
            ),
        )
      );


    if (
      !placeActuallyChanged &&
      !setupActuallyChanged
    ) {
      return plant;
    }


    /*
     * Prefer the event's preserved before-state.
     *
     * This matters for a shared Moment because
     * several Plant Stories may have started in
     * different Growing Places or Growing Setups.
     *
     * For older events, current Plant Story state
     * remains the safe compatibility fallback.
     */
    const previousPlaceId =
      plantTransition
        ?.fromGrowingPlaceId ??
      event
        .fromGrowingPlaceId ??
      plant
        .currentGrowingPlaceId;


    const transitionPreviousSetupIds =
      plantTransition
        ?.fromGrowingSetupIds ??
      event
        .fromGrowingSetupIds ??
      currentSetupIds;


    const previousPlaceIds =
      Array.from(
        new Set(
          [
            ...(
              plant
                .previousGrowingPlaceIds ??
              []
            ),

            placeActuallyChanged
              ? previousPlaceId
              : undefined,
          ].filter(
            (
              id,
            ): id is string =>
              Boolean(
                id,
              ),
          ),
        ),
      );


    const previousSetupIds =
      Array.from(
        new Set(
          [
            ...(
              plant
                .previousGrowingSetupIdsV2 ??
              []
            ),

            ...(
              setupActuallyChanged
                ? transitionPreviousSetupIds
                : []
            ),
          ],
        ),
      );


    const existingHistory =
      [
        ...(
          plant
            .growingHistory ??
          []
        ),
      ];


    /*
     * Close the currently open chapter.
     * We do not rewrite older closed history.
     */
    const closedHistory =
      existingHistory.map(
        historyEntry =>
          !historyEntry
            .endedDate
            ? {
                ...historyEntry,

                endedDate:
                  event.date,
              }
            : historyEntry,
      );


    const transplantDescription =
      event.transplantKind ===
        'potted-up'
        ? 'Potted up or changed container.'
        : event.transplantKind ===
            'container-to-ground'
          ? 'Transplanted from a container into the ground or a garden bed.'
          : event.transplantKind ===
              'ground-to-container'
            ? 'Transplanted from the ground or a garden bed into a container.'
            : event.transplantKind ===
                'place-to-place'
              ? 'Transplanted into a different growing place.'
              : event.transplantKind ===
                    'other' &&
                  event
                    .customTransplantLabel
                    ?.trim()
                ? event
                    .customTransplantLabel
                    .trim()
                : 'Growing conditions changed when this Plant Story was transplanted.';


    const nextHistoryEntry = {
      id:
        `${plant.id}-growing-history-${event.id}`,

      startedDate:
        event.date,

      growingPlaceId:
        nextPlaceId,

      growingSetupId:
        nextSetupIds[0],

      growingSetupIds:
        [
          ...nextSetupIds,
        ],

      gardenEventId:
        event.id,

      notes:
        isTransplanted
          ? transplantDescription
          : 'Growing Place changed when this Plant Story was moved.',
    };


    /*
     * A real transplant is also a genuine
     * harvest-timing milestone.
     *
     * Only timing explicitly waiting for
     * planted-out is resolved here. Timing
     * anchored to sowing, planting, purchase,
     * another event or a custom date is left
     * untouched.
     */
    const shouldResolvePlantedOutTiming =
      Boolean(
        isTransplanted,
      ) &&
      plant
        .harvestTimingReference
        ?.sourceType ===
        'planted-out';


    return {
      ...plant,

      currentGrowingPlaceId:
        nextPlaceId,

      previousGrowingPlaceIds:
        previousPlaceIds,

      currentGrowingSetupId:
        nextSetupIds[0],

      currentGrowingSetupIds:
        [
          ...nextSetupIds,
        ],

      previousGrowingSetupIdsV2:
        previousSetupIds,

      growingHistory: [
        ...closedHistory,

        nextHistoryEntry,
      ],

      plantedOutDate:
        shouldResolvePlantedOutTiming
          ? (
              plant.plantedOutDate ??
              event.date
            )
          : plant.plantedOutDate,

      harvestTimingReference:
        shouldResolvePlantedOutTiming
          ? {
              sourceType:
                'garden-event',

              eventId:
                event.id,
            }
          : plant
              .harvestTimingReference,

      updatedAt:
        new Date()
          .toISOString(),
    };
  }

  /* =======================================
     ADD EVENT
  ======================================= */

  function handleAddEvent(
    newEvent:
      GardenEvent,

    openJournalAfterSave =
      true,
  ) {
    const eventAlreadyExists =
      gardenData.events.some(
        event =>
          event.id ===
          newEvent.id,
      );


    const updatedGardenData = {
      ...gardenData,

      events:
        eventAlreadyExists
          ? gardenData.events
          : [
              ...gardenData.events,
              newEvent,
            ],

      plantStories:
        eventAlreadyExists
          ? gardenData
              .plantStories
          : gardenData
              .plantStories
              .map(
                plant =>
                  applyGrowingEventToPlant(
                    plant,
                    newEvent,
                  ),
              ),
    };


    setGardenData(
      updatedGardenData,
    );

    void saveGardenData(updatedGardenData).then(saved => {
      if (saved && !eventAlreadyExists && openJournalAfterSave) {
        registerSavedSetback(updatedGardenData, 'garden-event', newEvent.id);
      }
    });

    setIsAddEventOpen(
      false,
    );


    if (
      openJournalAfterSave
    ) {
      handleOpenJournalRecord(
        newEvent.id,
      );
    }
  }


  /* =======================================
     UPDATE EVENT
  ======================================= */

  function handleUpdateEvent(
    updatedEvent:
      GardenEvent,
  ) {
    /*
     * Existing event-driven growing-history
     * entries keep their event relationship
     * and follow a corrected event date.
     *
     * We deliberately do not try to
     * reconstruct an old Plant Story's entire
     * state from an edited historical Move
     * here. That deserves chronological
     * replay, not a lossy local guess.
     */
    const updatedGardenData = {
      ...gardenData,

      events:
        gardenData.events.map(
          event =>
            event.id ===
            updatedEvent.id
              ? { ...updatedEvent, importSource: event.importSource ?? updatedEvent.importSource }
              : event,
        ),

      plantStories:
        gardenData
          .plantStories
          .map(
            plant => {
              const growingHistory =
                plant
                  .growingHistory
                  ?.map(
                    historyEntry =>
                      historyEntry
                        .gardenEventId ===
                        updatedEvent.id
                        ? {
                            ...historyEntry,

                            startedDate:
                              updatedEvent.date,
                          }
                        : historyEntry,
                  );


              return {
                ...plant,

                growingHistory:
                  growingHistory ??
                  plant.growingHistory,
              };
            },
          ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );

    setIsAddEventOpen(
      false,
    );
  }




  /* =======================================
     ADD EVENT FROM PLAN
  ======================================= */

  function handleAddEventFromPlan(
    newEvent:
      GardenEvent,
  ) {
    const sourcePlan =
      planToRecord;


    if (
      !sourcePlan
    ) {
      handleAddEvent(
        newEvent,
      );

      return;
    }


    const now =
      new Date()
        .toISOString();


    const recordedPlan =
      getRecordedPlan(
        sourcePlan,
        'garden-event',
        newEvent.id,
        now,
      );


    const shouldUpdateGrowingJourney =
      sourcePlan.kind ===
        'plant-out' ||
      sourcePlan.kind ===
        'move';


    const actualGrowingPlaceId =
      newEvent
        .growingPlaceIds
        ?.length ===
      1
        ? newEvent
            .growingPlaceIds[0]
        : undefined;


    const affectedPlantIds =
      new Set(
        newEvent
          .plantStoryIds ??
        [],
      );


    const updatedPlantStories =
      gardenData
        .plantStories
        .map(
          plant => {
            if (
              !shouldUpdateGrowingJourney ||
              !affectedPlantIds.has(
                plant.id,
              )
            ) {
              return plant;
            }


            let nextPlant:
              PlantStory = {
                ...plant,
              };


            if (
              sourcePlan.kind ===
              'plant-out'
            ) {
              nextPlant = {
                ...nextPlant,

                plantedOutDate:
                  newEvent.date,
              };


              if (
                sourcePlan
                  .timingAssumption
              ) {
                nextPlant = {
                  ...nextPlant,

                  expectedHarvestDaysMin:
                    sourcePlan
                      .timingAssumption
                      .daysMin,

                  expectedHarvestDaysMax:
                    sourcePlan
                      .timingAssumption
                      .daysMax,

                  harvestTimingReference: {
                    sourceType:
                      'garden-event',

                    eventId:
                      newEvent.id,
                  },
                };
              }
            }


            if (
              !actualGrowingPlaceId ||
              actualGrowingPlaceId ===
                plant.currentGrowingPlaceId
            ) {
              return nextPlant;
            }


            const previousGrowingPlaceIds = [
              ...(
                plant
                  .previousGrowingPlaceIds ??
                []
              ),
            ];


            if (
              plant.currentGrowingPlaceId &&
              !previousGrowingPlaceIds.includes(
                plant.currentGrowingPlaceId,
              )
            ) {
              previousGrowingPlaceIds.push(
                plant.currentGrowingPlaceId,
              );
            }


            const nextGrowingHistory =
              [
                ...(
                  plant
                    .growingHistory ??
                  []
                ),
              ].map(
                entry => ({
                  ...entry,
                }),
              );


            if (
              nextGrowingHistory.length ===
                0 &&
              (
                plant.currentGrowingPlaceId ||
                plant.currentGrowingSetupId
              )
            ) {
              nextGrowingHistory.push({
                id:
                  crypto.randomUUID(),

                startedDate:
                  plant.plantedOutDate ??
                  plant.plantedDate,

                endedDate:
                  newEvent.date,

                growingPlaceId:
                  plant.currentGrowingPlaceId,

                growingSetupId:
                  plant.currentGrowingSetupId,

                notes:
                  'Earlier growing arrangement carried forward from this existing Plant Story. Its exact starting date was not separately recorded.',
              });
            }
            else {
              for (
                let index =
                  nextGrowingHistory.length -
                  1;

                index >=
                0;

                index -=
                1
              ) {
                if (
                  !nextGrowingHistory[
                    index
                  ].endedDate
                ) {
                  nextGrowingHistory[index] = {
                    ...nextGrowingHistory[index],

                    endedDate:
                      newEvent.date,
                  };

                  break;
                }
              }
            }


            nextGrowingHistory.push({
              id:
                crypto.randomUUID(),

              startedDate:
                newEvent.date,

              growingPlaceId:
                actualGrowingPlaceId,

              growingSetupId:
                plant.currentGrowingSetupId,

              gardenEventId:
                newEvent.id,
            });


            return {
              ...nextPlant,

              currentGrowingPlaceId:
                actualGrowingPlaceId,

              previousGrowingPlaceIds,

              growingHistory:
                nextGrowingHistory,
            };
          },
        );


    const updatedGardenData = {
      ...gardenData,

      events: [
        ...gardenData.events,
        newEvent,
      ],

      plantStories:
        updatedPlantStories,

      plans:
        replaceRecordedPlan(
          gardenData.plans ??
          [],
          recordedPlan,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );

    setPlanToRecord(
      null,
    );

    setIsAddEventOpen(
      false,
    );

    handleOpenJournalRecord(
      newEvent.id,
    );
  }


  /* =======================================
     ADD GARDEN PLAN
  ======================================= */

  async function handleAddGardenPlans(newPlans: GardenPlan[]) {
    const plans = gardenData.plans ?? [];
    const additions = newPlans.filter(newPlan => !plans.some(plan => plan.id === newPlan.id));
    if (!additions.length) return true;
    const updatedGardenData = { ...gardenData, plans: [...plans, ...additions] };
    if (!await saveGardenData(updatedGardenData)) return false;
    setGardenData(updatedGardenData);
    return true;
  }

  function handleAddGardenPlan(
    newPlan:
      GardenPlan,
  ) {
    if (gardenData.plans?.some(plan => plan.id === newPlan.id)) return;

    const updatedGardenData = {
      ...gardenData,

      plans: [
        ...(
          gardenData.plans ??
          []
        ),

        newPlan,
      ],
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     UPDATE GARDEN PLAN
  ======================================= */

  function handleUpdateGardenPlan(
    updatedPlan:
      GardenPlan,
  ) {
    const now =
      new Date()
        .toISOString();


    const planToSave:
      GardenPlan = {
        ...updatedPlan,

        updatedAt:
          now,
      };


    const updatedGardenData = {
      ...gardenData,

      plans:
        (
          gardenData.plans ??
          []
        ).map(
          plan =>
            plan.id ===
            planToSave.id
              ? planToSave
              : plan,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     RENAME COMPARISON
  ======================================= */

  function handleRenameSavedComparison(
    comparisonId:
      string,

    name:
      string,
  ) {
    const trimmedName =
      name.trim();


    if (
      !trimmedName
    ) {
      return;
    }


    const now =
      new Date()
        .toISOString();


    const updatedGardenData = {
      ...gardenData,

      savedComparisons:
        (
          gardenData
            .savedComparisons ??
          []
        ).map(
          comparison =>
            comparison.id ===
            comparisonId
              ? {
                  ...comparison,

                  name:
                    trimmedName,

                  updatedAt:
                    now,
                }
              : comparison,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  /* =======================================
     DELETE COMPARISON
  ======================================= */

  function handleDeleteSavedComparison(
    comparisonId:
      string,
  ) {
    const updatedGardenData = {
      ...gardenData,

      savedComparisons:
        (
          gardenData
            .savedComparisons ??
          []
        ).filter(
          comparison =>
            comparison.id !==
            comparisonId,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );


    if (
      activeSavedComparisonId ===
      comparisonId
    ) {
      setActiveSavedComparisonId(
        null,
      );

      setComparisonPlantIds(
        [],
      );
    }
  }


  /* =======================================
     DELETE EVENT
  ======================================= */

  function handleDeleteEvent(
    eventId:
      string,
  ) {
    const updatedGardenData = {
      ...gardenData,

      events:
        gardenData.events.filter(
          event =>
            event.id !==
            eventId,
        ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );


    if (
      selectedEventId ===
      eventId
    ) {
      setSelectedEventId(
        null,
      );
    }
  }


    /* =======================================
     HARVEST
  ======================================= */

  function applyHarvestPlantOutcome(
    harvest:
      HarvestRecord,

    plantStories:
      PlantStory[],
  ):
    PlantStory[] {
    /*
     * Most Harvest outcomes describe the
     * meaning of this particular gathering
     * without changing Plant Story lifecycle.
     *
     * "Finished" is deliberately different.
     *
     * When the gardener says this Harvest
     * finished the growing story, every
     * Plant Story attached to this Harvest
     * should immediately become completed.
     *
     * We deliberately DO NOT automatically
     * reopen a Plant Story when an existing
     * Harvest is later edited away from
     * "finished".
     *
     * Reopening is an explicit Plant Story
     * action because another later Harvest,
     * or a deliberate gardener decision,
     * may also have completed the story.
     */
    if (
      harvest.plantOutcome !==
        'finished' &&
      harvest.harvestType !==
        'final'
    ) {
      return plantStories
    }


    const affectedPlantIds =
      new Set(
        harvest.plantStoryIds,
      )


    const now =
      new Date()
        .toISOString()


    return plantStories.map(
      plant => {
        if (
          !affectedPlantIds.has(
            plant.id,
          )
        ) {
          return plant
        }


        return {
          ...plant,

          status:
            'finished',

          completedAt:
            harvest.date,

          updatedAt:
            now,
        }
      },
    )
  }


  function gardenWithNewHarvest(newHarvest: HarvestRecord): GardenData {
    return {
      ...gardenData,
      gardenNotes: gardenData.gardenNotes?.map(note => note.id === newHarvest.sourceObservationId
        ? { ...note, relationships: [...(note.relationships ?? []), {
          targetType: 'harvest' as const, targetId: newHarvest.id, label: newHarvest.cropDescription || 'Harvest',
        }] }
        : note),

      harvests: [
        ...gardenData.harvests,
        newHarvest,
      ],

      plantStories:
        applyHarvestPlantOutcome(
          newHarvest,
          gardenData.plantStories,
        ),
    };
  }

  function handleAddHarvest(newHarvest: HarvestRecord) {
    const updatedGardenData = gardenWithNewHarvest(newHarvest);
    setGardenData(updatedGardenData);
    void saveGardenData(updatedGardenData).then(saved => {
      if (saved && newHarvest.quality === 'poor' && registerSavedSetback(updatedGardenData, 'poor-harvest', newHarvest.id)) {
        setJustSavedHarvestId(newHarvest.id);
        setSprigHarvestDismissed(undefined);
        handleOpenHarvestRecord(newHarvest.id, true);
      }
    });
  }


  function handleAddHarvestFromPlan(
    newHarvest:
      HarvestRecord,
  ) {
    const sourcePlan =
      planToRecord


    if (
      !sourcePlan
    ) {
      handleAddHarvest(
        newHarvest,
      )

      return
    }


    const now =
      new Date()
        .toISOString()


    const recordedPlan =
      getRecordedPlan(
        sourcePlan,
        'harvest',
        newHarvest.id,
        now,
      )


    const updatedGardenData = {
      ...gardenData,

      harvests: [
        ...gardenData.harvests,
        newHarvest,
      ],

      plantStories:
        applyHarvestPlantOutcome(
          newHarvest,
          gardenData.plantStories,
        ),

      plans:
        replaceRecordedPlan(
          gardenData.plans ??
          [],
          recordedPlan,
        ),
    }


    setGardenData(
      updatedGardenData,
    )

    void saveGardenData(updatedGardenData).then(saved => {
      if (saved && newHarvest.quality === 'poor' && registerSavedSetback(updatedGardenData, 'poor-harvest', newHarvest.id)) {
        setJustSavedHarvestId(newHarvest.id);
        setSprigHarvestDismissed(undefined);
      }
    })

    setPlanToRecord(
      null,
    )

    handleCloseHarvestEditor()

    handleOpenHarvestRecord(
      newHarvest.id,
    )
  }


  function handleUpdateHarvest(
    updatedHarvest:
      HarvestRecord,
  ) {
    const updatedGardenData = {
      ...gardenData,

      harvests:
        gardenData
          .harvests
          .map(
            harvest =>
              harvest.id ===
              updatedHarvest.id
                ? updatedHarvest
                : harvest,
          ),

      plantStories:
        applyHarvestPlantOutcome(
          updatedHarvest,
          gardenData.plantStories,
        ),
    }


    setGardenData(
      updatedGardenData,
    )

    saveGardenData(
      updatedGardenData,
    )
  }


  function handleDeleteHarvest(
    harvestId:
      string,
  ) {
    const updatedGardenData = {
      ...gardenData,

      harvests:
        gardenData
          .harvests
          .filter(
            harvest =>
              harvest.id !==
              harvestId,
          ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );


    if (
      selectedHarvestId ===
      harvestId
    ) {
      setSelectedHarvestId(
        null,
      );
    }
  }


  function handleOpenNewHarvest(
    plantStoryIds:
      string[] =
      [],

    lockPlants =
      false,
  ) {
    setHarvestEditorRecord(
      null,
    );

    setHarvestInitialPlantStoryIds(
      plantStoryIds,
    );

    setHarvestInitialPlantsLocked(
      lockPlants,
    );

    setIsAddHarvestOpen(
      true,
    );
  }


  function handleOpenEditHarvest(
    harvest:
      HarvestRecord,
  ) {
    setHarvestEditorRecord(
      harvest,
    );

    setHarvestInitialPlantStoryIds(
      [],
    );

    setHarvestInitialPlantsLocked(
      false,
    );

    setIsAddHarvestOpen(
      true,
    );
  }


  function handleCloseHarvestEditor() {
    setIsAddHarvestOpen(
      false,
    );

    setHarvestEditorRecord(
      null,
    );

    setHarvestInitialPlantStoryIds(
      [],
    );

    setHarvestInitialPlantsLocked(
      false,
    );


    if (
      planToRecord?.kind ===
      'harvest'
    ) {
      setPlanToRecord(
        null,
      );
    }
  }




  /* =======================================
     DELETE / UPDATE PLANT
  ======================================= */

  function handleDeletePlant(
    plantId:
      string,
  ) {
    const plant = gardenData.plantStories.find(
      item => item.id === plantId,
    );
    const hasLineage = Boolean(
      plant?.parentPlantStoryId ||
      gardenData.plantStories.some(
        item => item.parentPlantStoryId === plantId,
      ) ||
      (gardenData.plantStoryLineageEvents ?? []).some(
        event =>
          event.sourcePlantStoryId === plantId ||
          event.allocations.some(
            allocation => allocation.descendantPlantStoryId === plantId,
          ),
      ),
    );

    if (hasLineage) {
      window.alert(
        'This Plant Story belongs to a shared lineage and cannot be permanently deleted without breaking its inherited history. Archive it instead.',
      );
      return;
    }

    const updatedGardenData = {
      ...gardenData,

      plantStories:
        gardenData
          .plantStories
          .filter(
            plant =>
              plant.id !==
              plantId,
          ),

      events:
        gardenData
          .events
          .map(event => ({
            ...event,
            plantStoryIds: event.plantStoryIds.filter(
              id => id !== plantId,
            ),
            plantGrowingTransitions:
              event.plantGrowingTransitions?.filter(
                transition => transition.plantStoryId !== plantId,
              ),
          })),

      harvests:
        gardenData.harvests.map(harvest => ({
          ...harvest,
          plantStoryIds: harvest.plantStoryIds.filter(
            id => id !== plantId,
          ),
        })),

      plans:
        gardenData.plans.map(plan => ({
          ...plan,
          plantStoryIds: plan.plantStoryIds?.filter(
            id => id !== plantId,
          ),
        })),

      gardenTrials:
        (gardenData.gardenTrials ?? []).map(trial => ({
          ...trial,
          relationships: (trial.relationships ?? []).filter(
            relationship => !(
              relationship.targetType === 'plant-story' &&
              relationship.targetId === plantId
            ),
          ),
          comparisonGroups: (trial.comparisonGroups ?? [])
            .map(group => ({
              ...group,
              plantStoryIds: group.plantStoryIds.filter(
                id => id !== plantId,
              ),
            }))
            .filter(group => group.plantStoryIds.length > 0),
        })),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );

    setSelectedPlantId(
      null,
    );

    setJourneyHistory(
      [],
    );
  }


  function handleUpdatePlant(
    updatedPlant:
      PlantStory,
  ) {
    const updatedGardenData = {
      ...gardenData,

      plantStories:
        gardenData
          .plantStories
          .map(
            plant =>
              plant.id ===
              updatedPlant.id
                ? updatedPlant
                : plant,
          ),
    };


    setGardenData(
      updatedGardenData,
    );

    saveGardenData(
      updatedGardenData,
    );
  }


  function handleSplitPlantStory(
    request: PlantStorySplitRequest,
  ): string | undefined {
    try {
      const result = splitPlantStory(
        gardenData,
        request,
      );

      setGardenData(
        result.gardenData,
      );

      saveGardenData(
        result.gardenData,
      );

      setSelectedPlantId(
        result.descendants[0]?.id ??
        request.sourcePlantStoryId,
      );

      return undefined;
    } catch (error) {
      return error instanceof Error
        ? error.message
        : 'Sprig could not separate this planting.';
    }
  }


  /* =======================================
     RESTORE GARDEN
  ======================================= */

  async function handleRestoreGarden(
    restoredGardenData:
      typeof gardenData,
  ) {
    const safetyBackupTime =
      new Date()
        .toISOString()
        .slice(
          0,
          16,
        )
        .replace(
          'T',
          '-',
        )
        .replace(
          ':',
          '',
        );


    downloadGardenBackup(
      gardenData,

      `sprig-safety-backup-before-restore-${safetyBackupTime}.json`,
    );


    const saved = await saveGardenData(restoredGardenData, { alertOnFailure: false });
    if (!saved) return false;

    setGardenData(
      restoredGardenData,
    );

    setJourneyHistory(
      [],
    );

    setSelectedPlantId(
      null,
    );

    setSelectedEventId(
      null,
    );

    setSelectedHarvestId(
      null,
    );

    setSelectedGrowingPlaceId(
      null,
    );

    setSelectedKnowledgeRecord(
      null,
    );

    setSelectedGardenTrialId(
      null,
    );

    setSelectedPurchase(
      null,
    );

    clearLibraryRecordDestination();

    setLibraryViewToOpen(
      null,
    );

    closeTransientNavigationState();

    setActivePage(
      'gate',
    );
    return true;
  }


  const selectedHarvest =
    gardenData.harvests.find(
      harvest =>
        harvest.id ===
        selectedHarvestId,
    );


  const selectedPlant =
    gardenData
      .plantStories
      .find(
        plant =>
          plant.id ===
          selectedPlantId,
      );


  const selectedEvent =
    gardenData.events.find(
      event =>
        event.id ===
        selectedEventId,
    );


  const selectedGrowingPlace =
    gardenData
      .growingPlaces
      .find(
        place =>
          place.id ===
          selectedGrowingPlaceId,
      );


  /* =======================================
     WAIT FOR GARDEN DATABASE
  ======================================= */

  if (
    !isGardenDatabaseReady
  ) {
    return (
      <main className="page-shell">
        <section className="content-card">
          <p className="eyebrow">
            SPRIG
          </p>

          <h1>
            Opening your garden…
          </h1>

          <p>
            Sprig is checking its local
            garden database.
          </p>
        </section>
      </main>
    );
  }


  if (
    gardenDatabaseError
  ) {
    return (
      <main className="page-shell">
        <section className="content-card">
          <p className="eyebrow">
            GARDEN STORAGE
          </p>

          <h1>
            Your garden has not been changed
          </h1>

          <p>
            Sprig could not safely open its
            garden database.
          </p>

          <p>
            {gardenDatabaseError}
          </p>

          <p>
            Your previous local garden has
            not been deleted or replaced.
          </p>
        </section>
      </main>
    );
  }


  if (
    !hasEnteredGarden
  ) {
    return (
      <Welcome
        gardenerNickname={gardenerNickname}
        onSaveNickname={saveGardenerNickname}
        onGuide={() => {
          setHasEnteredGarden(true);
          setActivePage('how-to-use');
        }}
        onEnter={() =>
          setHasEnteredGarden(
            true,
          )
        }
      />
    );
  }

  if (activePage === 'garden-nickname') {
    return <FunctionPageTemplate activePage="garden-nickname" onNavigate={handleNavigate}
      pageId="garden-nickname-top" eyebrow="Garden of Mine" title="Your garden nickname"
      journeyBackLabel={journeyBackLabel ? 'Back to ' + journeyBackLabel : undefined}
      onJourneyBack={() => handleJourneyBack('gate')} showBackToTop={false}>
      <GardenNicknameEditor name={gardenerNickname} onSave={saveGardenerNickname} />
    </FunctionPageTemplate>;
  }

  if (activePage === 'compost') {
    return <Compost key={compostBatchId ?? 'overview'} garden={gardenData} save={saveCompost}
      batchId={compostBatchId} openBatch={openCompostBatch}
      onNavigate={page => page === 'compost' ? navigateToCompostOverview() : handleNavigate(page)}
      openPlant={handleOpenPlantRecord} openBed={handleOpenGrowingPlaceRecord}
      openIngredient={handleOpenIngredientRecord} openReminder={handleOpenCalendarPlanRecord}
      journeyBackLabel={journeyBackLabel}
      onBack={() => handleJourneyBack('compost')}
      onHome={navigateToCompostOverview} />;
  }

  if (activePage === 'how-to-use') {
    return <GettingStarted onNavigate={handleNavigate} />;
  }

  /* =======================================
     HARVEST DETAIL
  ======================================= */

  if (
    selectedHarvest
  ) {
    return (
      <>
        <HarvestDetail
          justQuickSaved={justSavedHarvestId === selectedHarvest.id}
          showQuickSprig={sprigHarvestDismissed !== selectedHarvest.id &&
            (selectedHarvest.quality !== 'poor' ||
              (justSavedSetback?.kind === 'poor-harvest' && justSavedSetback.targetId === selectedHarvest.id))}
          onDismissQuickSprig={() => setSprigHarvestDismissed(selectedHarvest.id)}
          harvest={
            selectedHarvest
          }

          harvests={
            gardenData.harvests
          }

          plants={
            gardenData.plantStories
          }

          journeyBackLabel={
            journeyBackLabel
          }

          onBack={() =>
            handleJourneyBack(
              'harvest',
            )
          }

          onOpenHarvests={() =>
            handleNavigate(
              'harvest',
            )
          }

          onEdit={
            handleOpenEditHarvest
          }

          onRecordAnotherHarvest={
            harvest =>
              handleOpenNewHarvest(
                harvest.plantStoryIds,
                false,
              )
          }

          onDelete={
            harvestId => {
              handleDeleteHarvest(
                harvestId,
              );

              handleJourneyBack(
                'harvest',
              );
            }
          }

          onOpenPlant={
            handleOpenPlantRecord
          }

          onNavigate={
            handleNavigate
          }
        />


        {isAddHarvestOpen && (
      <AddHarvestForm
      plants={
        gardenData.plantStories
      }
    
      growingPlaces={
        gardenData.growingPlaces
      }
    
      events={
        gardenData.events
      }
    
      harvests={
        gardenData.harvests
      }
    
      products={
        gardenData.products ??
        []
      }
      

 

            harvest={
              harvestEditorRecord
            }

            initialPlantStoryIds={
              harvestInitialPlantStoryIds
            }

            onSaveHarvest={
              harvest => {
                if (
                  harvestEditorRecord
                ) {
                  handleUpdateHarvest(
                    harvest,
                  );
                }
                else {
                  handleAddHarvest(
                    harvest,
                  );
                }


                setSelectedHarvestId(
                  harvest.id,
                );

                handleCloseHarvestEditor();
              }
            }

            onClose={
              handleCloseHarvestEditor
            }
          />
        )}
      </>
    );
  }


  /* =======================================
     JOURNAL ENTRY DETAIL
  ======================================= */

  if (
    selectedEvent
  ) {
    return (
      <>
        <JournalEntryDetail
          sprigSupport={justSavedSetback?.kind === 'garden-event' && justSavedSetback.targetId === selectedEvent.id
            ? renderSavedPestSupport(justSavedSetback) : undefined}
          events={gardenData.events}
          onOpenEvent={handleOpenJournalRecord}
          weatherReadings={gardenData.weatherReadings ?? []}
          weatherLocation={gardenData.weatherLocation}
          onOpenWeatherReading={handleOpenWeatherReading}
          event={
            selectedEvent
          }
          onOpenImport={hasGardenImportSource(gardenData, selectedEvent.importSource)
            ? () => handleOpenImportSource(selectedEvent.importSource!)
            : undefined}

          plants={
            gardenData.plantStories
          }

          growingPlaces={
            gardenData.growingPlaces
          }

      
          products={
            gardenData.products ??
            []
          }

          journeyBackLabel={
            journeyBackLabel
          }

          onBack={() =>
            handleJourneyBack(
              'journal',
            )
          }

          onOpenJournal={() =>
            handleNavigate(
              'journal',
            )
          }

          onEdit={() =>
            setIsAddEventOpen(
              true,
            )
          }

          onDelete={
            eventId => {
              handleDeleteEvent(
                eventId,
              );

              handleJourneyBack(
                'journal',
              );
            }
          }

          onOpenPlant={
            handleOpenPlantRecord
          }

          onOpenGrowingPlace={
            handleOpenGrowingPlaceRecord
          }

          onOpenProduct={
            handleOpenProductRecord
          }

          onNavigate={
            handleNavigate
          }
        />


        {isAddEventOpen && (
          <AddEventForm
            weather={gardenData}
            plantId=""

            plants={
              gardenData.plantStories
            }

            growingPlaces={
              gardenData.growingPlaces
            }

            onAddGrowingPlace={
              handleAddGrowingPlace
            }
            
            onAddRecipe={
              handleAddRecipe
            }

            growingSetups={
              gardenData.growingSetups ??
              []
            }

            products={
              gardenData.products ??
              []
            }
            onAddProduct={
              handleAddProduct
            }
            
            onAddPurchase={
              handleAddPurchase
            }

            eventToEdit={
              selectedEvent
            }

            onAddEvent={
              handleAddEvent
            }

            onUpdateEvent={
              handleUpdateEvent
            }

            onClose={() =>
              setIsAddEventOpen(
                false,
              )
            }
          />
        )}
      </>
    );
  }


  /* =======================================
     GROWING PLACE DETAIL
  ======================================= */

  if (
    selectedGrowingPlace
  ) {
    return (
      <>
        <GrowingPlaceDetail
          onPlanWateringCheck={() => openWateringCheck({ placeId: selectedGrowingPlace.id })}
          onPlantingAdvice={(id, following, topic) => openPlantingAdvice(id, following, topic, !following && !topic)}
          compostSection={compostApplications({ bedId: selectedGrowingPlace.id })}
          placeHistory={buildGrowingPlaceHistory(gardenData, selectedGrowingPlace)}
          onRecordPlaceChange={() => setPlaceChangeEditorId(selectedGrowingPlace.id)}
          onOpenPlaceHistoryRecord={target => {
            if (target.kind === 'note') handleOpenKnowledgeRecord('garden-note', target.id);
            else if (target.kind === 'plant') handleOpenPlantRecord(target.id);
            else if (target.kind === 'harvest') handleOpenHarvestRecord(target.id);
            else if (target.kind === 'compost') openCompostBatch(target.id);
            else handleOpenJournalRecord(target.id);
          }}
          onSaveLayout={handleUpdateGrowingPlace}
          weatherReadings={(gardenData.weatherReadings ?? []).filter(reading => reading.growingPlaceId === selectedGrowingPlace.id)}
          onOpenWeatherReading={handleOpenWeatherReading}
          growingPlace={
            selectedGrowingPlace
          }

          plants={
            gardenData.plantStories
          }

          events={
            gardenData.events
          }

          growingSetups={
            gardenData.growingSetups ??
            []
          }

          journeyBackLabel={
            journeyBackLabel
          }

          onBack={() =>
            handleJourneyBack(
              'growing-places',
            )
          }

          onOpenGardenMap={() => {
            window.location.hash = gardenMapHash + '?' + new URLSearchParams({ place: selectedGrowingPlace.id });
            handleNavigate('growing-places');
          }}

          onOpenGrowingPlaces={() =>
            handleNavigate(
              'growing-places',
            )
          }

          onEdit={() =>
            setGrowingPlaceToEdit(
              selectedGrowingPlace,
            )
          }

          onDelete={() =>
            handleDeleteGrowingPlace(
              selectedGrowingPlace.id,
            )
          }

          onOpenPlant={
            handleOpenPlantRecord
          }

          onOpenEvent={
            handleOpenJournalRecord
          }

          onOpenRecipe={
            handleOpenGrowingRecipeRecord
          }

          onNavigate={
            handleNavigate
          }
        />

        {placeChangeEditorId === selectedGrowingPlace.id && <QuickObservationForm
          place={selectedGrowingPlace}
          onClose={() => setPlaceChangeEditorId(undefined)}
          onSave={async note => {
            const next = { ...gardenData, gardenNotes:[...(gardenData.gardenNotes ?? []), note] };
            if (!await saveGardenData(next)) return false;
            setGardenData(next);
            setPlaceChangeEditorId(undefined);
            return true;
          }} />}

        {growingPlaceToEdit && (
          <AddGrowingPlaceForm
            placeToEdit={
              growingPlaceToEdit
            }

            onAddPlace={
              handleAddGrowingPlace
            }

            onUpdatePlace={
              updatedPlace => {
                handleUpdateGrowingPlace(
                  updatedPlace,
                );

                setGrowingPlaceToEdit(
                  null,
                );
              }
            }

            onClose={() =>
              setGrowingPlaceToEdit(
                null,
              )
            }
          />
        )}
      </>
    );
  }


  /* =======================================
     COMPARISON
  ======================================= */

  if (
    activePage ===
    'comparison'
  ) {
    return (
      <PlantComparison
      onSaveWeatherHistory={handleSaveWeatherHistory}
      gardenData={gardenData}
    
      plantIds={
        comparisonPlantIds
      }
    
      activeSavedComparisonId={
        activeSavedComparisonId
      }
    
      plants={
        gardenData.plantStories
      }
    
      growingPlaces={
        gardenData.growingPlaces
      }
    
      growingSetups={
        gardenData.growingSetups ??
        []
      }
    
      ingredients={
        gardenData.ingredients ??
        []
      }
    
      products={
        gardenData.products ??
        []
      }
    
      events={
        gardenData.events
      }
    
      harvests={
        gardenData.harvests
      }
    
      backLabel={
        activeSavedComparisonId
          ? 'Back to Comparisons'
          : 'Back to Plants'
      }
    
      onBack={() =>
        handleJourneyBack(
          activeSavedComparisonId
            ? 'comparisons'
            : 'plants',
        )
      }
    
      onEditComparison={
        plantStoryIds => {
          setJourneyHistory(
            [],
          );
    
          setComparisonPlantIds(
            plantStoryIds,
          );
    
          setActivePage(
            'plants',
          );
        }
      }
    
      onSaveComparison={
        handleSavePlantComparison
      }
    
      onNavigate={
        handleNavigate
      }
      
      onOpenRelationship={
        handleOpenKnowledgeRelationship
      }
      />
    );
  }


  /* =======================================
     PLANT DETAIL
  ======================================= */

  if (
    selectedPlant
  ) {
    return (
      <>
            <PlantDetail
          onPlanWateringCheck={() => openWateringCheck({ plantId: selectedPlant.id })}
          compostSection={compostApplications({ plantId: selectedPlant.id })}
          onOpenObservation={id => handleOpenKnowledgeRelationship('garden-note', id)}
          onAddPlan={handleAddGardenPlan}
          onSaveWeatherHistory={handleSaveWeatherHistory}
          onOpenWeatherReading={handleOpenWeatherReading}
          plant={
            selectedPlant
          }

          gardenData={
            gardenData
          }

          plants={
            gardenData.plantStories
          }

          growingPlaces={
            gardenData.growingPlaces
          }

          growingSetups={
            gardenData.growingSetups ??
            []
          }

          ingredients={
            gardenData.ingredients ??
            []
          }

          products={
            gardenData.products ??
            []
          }

          events={
            gardenData.events
          }

          harvests={
            gardenData.harvests
          }

          journeyBackLabel={
            journeyBackLabel
          }
          onOpenPlant={
            handleOpenPlantRecord
          }

          onComparePlants={
            plantIds => {
              rememberCurrentJourneyState();

              setComparisonPlantIds(
                plantIds,
              );

              setActiveSavedComparisonId(
                null,
              );

              setSelectedPlantId(
                null,
              );

              setActivePage(
                'comparison',
              );
            }
          }

          
          onNavigate={
            handleNavigate
          }

          onOpenGrowingPlace={
            handleOpenGrowingPlaceRecord
          }

          onOpenHarvest={
            handleOpenHarvestRecord
          }

          onAddHarvest={
            plantStoryIds =>
              handleOpenNewHarvest(
                plantStoryIds,
                true,
              )
          }

          onOpenJournalEntry={
            handleOpenJournalRecord
          }

          onBack={() =>
            handleJourneyBack(
              'plants',
            )
          }

          onOpenPlants={() =>
            handleNavigate(
              'plants',
            )
          }

          onAddEvent={() =>
            setIsAddEventOpen(
              true,
            )
          }

          onAddPlant={
            handleAddPlant
          }

          onAddGrowingPlace={
            handleAddGrowingPlace
          }

          onAddRecipe={
            handleAddRecipe
          }

          onAddIngredient={
            handleAddIngredient
          }

          onAddProduct={
            handleAddProduct
          }

          onDeleteEvent={
            handleDeleteEvent
          }

          onDeletePlant={
            handleDeletePlant
          }

          onUpdatePlant={
            handleUpdatePlant
          }

          onSplitPlantStory={
            handleSplitPlantStory
          }

          onStartLineageTrial={
            handleStartLineageTrial
          }
        />


        {isAddEventOpen &&
          selectedPlantId && (
            <AddEventForm
              weather={gardenData}
              plantId={
                selectedPlantId
              }

              plants={
                gardenData.plantStories
              }

              growingPlaces={
                gardenData.growingPlaces
              }

              onAddGrowingPlace={
                handleAddGrowingPlace
              }
              
              onAddRecipe={
                handleAddRecipe
              }
              
              growingSetups={
                gardenData.growingSetups ??
                []
              }

              products={
                gardenData.products ??
                []
              }
              onAddProduct={
                handleAddProduct
              }
              
              onAddPurchase={
                handleAddPurchase
              }

              onAddEvent={
                newEvent =>
                  handleAddEvent(
                    newEvent,
                    false,
                  )
              }

              onAddHarvest={
                plantStoryIds => {
                  setIsAddEventOpen(
                    false,
                  );

                  handleOpenNewHarvest(
                    plantStoryIds,
                    true,
                  );
                }
              }

              onClose={() =>
                setIsAddEventOpen(
                  false,
                )
              }
            />
          )}


        {isAddHarvestOpen && (
          <AddHarvestForm
          lockPlantContext={harvestInitialPlantsLocked}
          plants={
            gardenData.plantStories
          }
        
          growingPlaces={
            gardenData.growingPlaces
          }
        
          events={
            gardenData.events
          }
        
          harvests={
            gardenData.harvests
          }
        
          products={
            gardenData.products ??
            []
          }

  

            harvest={
              harvestEditorRecord
            }

            initialPlantStoryIds={
              harvestInitialPlantStoryIds
            }

            onSaveHarvest={
              harvest => {
                if (
                  harvestEditorRecord
                ) {
                  handleUpdateHarvest(
                    harvest,
                  );
                }
                else {
                  handleAddHarvest(
                    harvest,
                  );
                }


                handleCloseHarvestEditor();
              }
            }

            onClose={
              handleCloseHarvestEditor
            }
          />
        )}


        {isAddRecipeOpen && (
          <AddRecipeForm
            ingredients={
              gardenData.ingredients ??
              []
            }

            products={
              gardenData.products ??
              []
            }

            growingSetups={
              gardenData.growingSetups ??
              []
            }

            onAddRecipe={
              handleAddRecipe
            }

            onAddIngredient={
              handleAddIngredient
            }

            onAddProduct={
              handleAddProduct
            }

            onAddPurchase={
              handleAddPurchase
            }

            onClose={() =>
              setIsAddRecipeOpen(
                false,
              )
            }
          />
        )}
      </>
    );
  }


  /* =======================================
    COMPARISONS
======================================= */

if (
  activePage ===
  'comparisons'
) {
  return (
    <Comparisons
      comparisons={
        gardenData.savedComparisons ??
        []
      }

      plants={
        gardenData.plantStories
      }

      onOpenComparison={
        comparison =>
          handleOpenComparisonRecord(
            comparison.id,
          )
      }

      onRenameComparison={
        handleRenameSavedComparison
      }

      onDeleteComparison={
        handleDeleteSavedComparison
      }

      onBack={() =>
        handleJourneyBack(
          'plants',
        )
      }

      onNavigate={
        handleNavigate
      }
    />
  );
}
  /* =======================================
     JOURNAL
  ======================================= */

  if (
    activePage ===
    'journal'
  ) {
    return (
      <>
        <Journal
          weather={gardenData}
          onOpenWeatherReading={handleOpenWeatherReading}
          events={
            gardenData.events
          }

          plants={
            gardenData.plantStories
          }

          onAddEntry={() => {
            setSprigJournalNotes(undefined);
            setSelectedPlantId(
              null,
            );

            setSelectedEventId(
              null,
            );

            setSelectedGrowingPlaceId(
              null,
            );

            clearLibraryRecordDestination();

            setIsAddEventOpen(
              true,
            );
          }}

          onOpenEntry={
            handleOpenJournalRecord
          }

          onDeleteEvent={
            handleDeleteEvent
          }

          onNavigate={
            handleNavigate
          }

          journeyBackLabel={journeyBackLabel}

          onJourneyBack={() =>
            handleJourneyBack('gate')
          }
        />


        {isAddEventOpen && (
          <AddEventForm
            initialNotes={sprigJournalNotes}
            weather={gardenData}
            plantId=""

            plants={
              gardenData.plantStories
            }

            growingPlaces={
              gardenData.growingPlaces
            }

            onAddGrowingPlace={
              handleAddGrowingPlace
            }
            
            onAddRecipe={
              handleAddRecipe
            }
            
            growingSetups={
              gardenData.growingSetups ??
              []
            }

            products={
              gardenData.products ??
              []
            }
            onAddProduct={
              handleAddProduct
            }
            
            onAddPurchase={
              handleAddPurchase
            }

            onAddEvent={
              handleAddEvent
            }

            onAddHarvest={
              plantStoryIds => {
                setIsAddEventOpen(
                  false,
                );

                handleNavigate(
                  'harvest',
                );

                handleOpenNewHarvest(
                  plantStoryIds,
                  false,
                );
              }
            }

            onClose={() =>
              setIsAddEventOpen(
                false,
              )
            }
          />
        )}


        {isAddRecipeOpen && (
          <AddRecipeForm
            ingredients={
              gardenData.ingredients ??
              []
            }

            products={
              gardenData.products ??
              []
            }

            growingSetups={
              gardenData.growingSetups ??
              []
            }

            onAddRecipe={
              handleAddRecipe
            }

            onAddIngredient={
              handleAddIngredient
            }

            onAddProduct={
              handleAddProduct
            }

            onAddPurchase={
              handleAddPurchase
            }

            onClose={() =>
              setIsAddRecipeOpen(
                false,
              )
            }
          />
        )}
      </>
    );
  }


  /* =======================================
     PLANTS
  ======================================= */

  if (
    activePage ===
    'plants'
  ) {
    return (
      <>
                <Plants
          firstPlantMoment={renderFirstSprigPlant('plants')}
          plants={
            gardenData.plantStories
          }

          growingPlaces={
            gardenData.growingPlaces
          }

          growingSetups={
            gardenData.growingSetups ??
            []
          }

          ingredients={
            gardenData.ingredients ??
            []
          }

          products={
            gardenData.products ??
            []
          }

          events={
            gardenData.events
          }

          harvests={
            gardenData.harvests
          }

          onOpenPlant={
            handleOpenPlantRecord
          }

          onAddPlant={() => {
            setPlanToRecord(
              null,
            );

            setIsAddPlantOpen(
              true,
            );
          }}

          initialComparePlantIds={
            activeSavedComparisonId
              ? comparisonPlantIds
              : []
          }

          onComparePlants={
            plantIds => {
              rememberCurrentJourneyState();

              setComparisonPlantIds(
                plantIds,
              );

              setActivePage(
                'comparison',
              );
            }
          }

          onNavigate={
            handleNavigate
          }

          journeyBackLabel={journeyBackLabel}

          onJourneyBack={() =>
            handleJourneyBack('gate')
          }
        />


        {isAddPlantOpen && (
          <AddPlantForm
            PlantStories={gardenData.plantStories}
            onAddPlan={handleAddGardenPlan}
            weather={gardenData}
            onSaveWeatherHistory={handleSaveWeatherHistory}
            GrowingPlaces={
              gardenData.growingPlaces
            }

            GrowingSetups={
              gardenData.growingSetups ??
              []
            }

            Ingredients={
              gardenData.ingredients ??
              []
            }

            Products={
              gardenData.products ??
              []
            }

            planToRecord={
              planToRecord ??
              undefined
            }

            onAddPlant={
              planToRecord
                ? handleAddPlantFromPlan
                : handleAddPlant
            }

            onAddPlantWithSplit={
              planToRecord
                ? undefined
                : handleAddPlantWithSplit
            }

            onAddGrowingPlace={
              handleAddGrowingPlace
            }

            onAddIngredient={
              handleAddIngredient
            }

            onAddProduct={
              handleAddProduct
            }

            onAddRecipe={
              handleAddRecipe
            }

            onUpdateRecipe={
              handleUpdateRecipe
            }

            onDeleteRecipe={
              handleDeleteRecipe
            }

            onClose={
              planToRecord
                ? handleClosePlanPlantEditor
                : () =>
                    setIsAddPlantOpen(
                      false,
                    )
            }
          />
        )}
      </>
    );
  }


  /* =======================================
     GROWING
  ======================================= */

  if (
    activePage ===
    'growing-places'
  ) {
    return (
      <>
        <GardenPlaces
          gardenMapFeatures={gardenData.gardenMapFeatures}
          mapPlants={gardenData.plantStories}
          mapPlans={gardenData.plans ?? []}
          onSaveMapFeatures={gardenMapFeatures => handleGardenKnowledgeDataChange({ ...gardenData, gardenMapFeatures })}
          onCreateMapPlace={handleAddGrowingPlace}
          onEditMapPlace={setGrowingPlaceToEdit}
          onPlantingAdvice={id => openPlantingAdvice(id, false, undefined, true)}
          onUpdatePlace={handleUpdateGrowingPlace}
          gardenPlaces={
            gardenData.growingPlaces
          }

          growingSetups={
            gardenData.growingSetups ??
            []
          }

          ingredients={
            gardenData.ingredients ??
            []
          }

          products={
            gardenData.products ??
            []
          }

          section={
            growingSection
          }

          setupSection={
            growingSetupSection
          }

          onSectionChange={
            nextSection => {
              setGrowingSection(
                nextSection,
              );

              if (
                nextSection !==
                'setups'
              ) {
                setGrowingSetupSection(
                  'overview',
                );
              }
            }
          }

          onSetupSectionChange={
            setGrowingSetupSection
          }

          journeyBackLabel={
            journeyBackLabel
          }

          onJourneyBack={
            journeyBackLabel
              ? () =>
                  handleJourneyBack(
                    'growing-places',
                  )
              : undefined
          }

          onAddPlace={() =>
            setIsAddGrowingPlaceOpen(
              true,
            )
          }

          onAddSetup={() =>
            setIsAddRecipeOpen(
              true,
            )
          }

          onAddIngredient={() => {
            setIsAddIngredientOpen(
              true,
            );
          }}

          onAddProduct={() => {
            setIsAddProductOpen(
              true,
            );
          }}

          onOpenPlace={
            handleOpenGrowingPlaceRecord
          }

          onOpenSetup={
            handleOpenGrowingRecipeRecord
          }

          onOpenIngredient={
            handleOpenIngredientRecord
          }

          onOpenProduct={
            handleOpenProductRecord
          }

          onOpenLibrary={
            handleOpenGrowingLibrary
          }

          onNavigate={
            handleNavigate
          }
        />


        {(isAddGrowingPlaceOpen ||
          growingPlaceToEdit) && (
          <AddGrowingPlaceForm
            placeToEdit={
              growingPlaceToEdit ??
              undefined
            }

            onAddPlace={
              newPlace => {
                handleAddGrowingPlace(
                  newPlace,
                );

                setIsAddGrowingPlaceOpen(
                  false,
                );
              }
            }

            onUpdatePlace={
              updatedPlace => {
                handleUpdateGrowingPlace(
                  updatedPlace,
                );

                setIsAddGrowingPlaceOpen(
                  false,
                );
              }
            }

            onClose={() => {
              setIsAddGrowingPlaceOpen(
                false,
              );

              setGrowingPlaceToEdit(
                null,
              );
            }}
          />
        )}


{isAddRecipeOpen && (
          <AddRecipeForm
            ingredients={
              gardenData.ingredients ??
              []
            }

            products={
              gardenData.products ??
              []
            }

            growingSetups={
              gardenData.growingSetups ??
              []
            }

            onAddRecipe={
              handleAddRecipe
            }

            onAddIngredient={
              handleAddIngredient
            }

            onAddProduct={
              handleAddProduct
            }

            onAddPurchase={
              handleAddPurchase
            }

            onClose={() =>
              setIsAddRecipeOpen(
                false,
              )
            }
          />
        )}


        {isAddIngredientOpen && (
          <AddIngredientForm
            onAddIngredient={
              ingredient => {
                handleAddIngredient(
                  ingredient,
                );

                setIsAddIngredientOpen(
                  false,
                );
              }
            }

            onUpdateIngredient={
              handleUpdateIngredient
            }

            onAddPurchase={
              handleAddPurchase
            }

            onClose={() =>
              setIsAddIngredientOpen(
                false,
              )
            }
          />
        )}


        {isAddProductOpen && (
          <AddProductForm
            product={
              null
            }

            mode="new"

            initialPurchase={
              null
            }

            onSave={(
              product,
              purchase,
            ) => {
              handleAddProduct(
                product,
              );

              if (
                purchase
              ) {
                handleAddPurchase(
                  purchase,
                );
              }

              setIsAddProductOpen(
                false,
              );
            }}

            onClose={() =>
              setIsAddProductOpen(
                false,
              )
            }
          />
        )}
      </>
    );
  }


  /* =======================================
     HARVEST
  ======================================= */

  if (
    activePage ===
    'harvest'
  ) {
    return (
      <>
        <Harvest
          harvests={
            gardenData.harvests
          }

          plants={
            gardenData.plantStories
          }

          onRecordHarvest={() =>
            handleOpenNewHarvest(
              [],
              false,
            )
          }

          onOpenHarvest={
            handleOpenHarvestRecord
          }

          onNavigate={
            handleNavigate
          }

          journeyBackLabel={journeyBackLabel}

          onJourneyBack={() =>
            handleJourneyBack('gate')
          }
        />


        {isAddHarvestOpen && (
         <AddHarvestForm
         plants={
           gardenData.plantStories
         }
       
         growingPlaces={
           gardenData.growingPlaces
         }
       
         events={
           gardenData.events
         }
       
         harvests={
           gardenData.harvests
         }
       
         products={
           gardenData.products ??
           []
         }

   
            harvest={
              harvestEditorRecord
            }

            initialPlantStoryIds={
              harvestInitialPlantStoryIds
            }

            onSaveHarvest={
              harvest => {
                if (
                  harvestEditorRecord
                ) {
                  handleUpdateHarvest(
                    harvest,
                  );
                }
                else {
                  handleAddHarvest(
                    harvest,
                  );
                }


                setSelectedHarvestId(
                  harvest.id,
                );

                handleCloseHarvestEditor();
              }
            }

            onClose={
              handleCloseHarvestEditor
            }
          />
        )}
      </>
    );
  }


  /* =======================================
     SEARCH
  ======================================= */

  if (
    activePage ===
    'search'
  ) {
    return (
      <>
        <GlobalSearch
          gardenData={
            gardenData
          }

          onOpenResult={
            handleOpenGlobalSearchResult
          }

          onNavigate={
            handleNavigate
          }
        />


        {selectedPurchase && (
          <PurchaseEditor
            purchase={
              selectedPurchase
            }

            mode="edit"

            itemType={
              selectedPurchase.itemType
            }

            itemName={
              selectedPurchase.itemName
            }

            onSave={
              purchase => {
                handleUpdatePurchase(
                  purchase,
                );

                setSelectedPurchase(
                  null,
                );
              }
            }

            onClose={() =>
              setSelectedPurchase(
                null,
              )
            }
          />
        )}
      </>
    );
  }


  /* =======================================
     GARDEN TRIALS
  ======================================= */

  if (
    activePage ===
    'garden-trials'
  ) {
    return (
      <GardenTrials
        onSaveWeatherHistory={handleSaveWeatherHistory}
        gardenData={
          gardenData
        }

        initialTrialId={
          selectedGardenTrialId
        }

        initialInvestigation={(gardenData.gardenInvestigations ?? []).find(item => item.id === trialInvestigationId)}
        initialObservation={(gardenData.gardenNotes ?? []).find(note => note.id === trialObservationId)}
        initialPlantingTrial={plantingTrialDraft}
        onInvestigationDraftClose={() => {
          setTrialInvestigationId(null);
          setTrialObservationId(undefined);
          setPlantingTrialDraft(undefined);
        }}

        journeyBackLabel={
          journeyBackLabel
        }

        onJourneyBack={
          journeyBackLabel
            ? () =>
                handleJourneyBack(
                  'garden-trials',
                )
            : undefined
        }

        onGardenDataChange={
          handleGardenTrialDataChange
        }

        onTrialSelectionChange={
          setSelectedGardenTrialId
        }

        onNavigate={
          handleNavigate
        }

        onOpenRelationship={
          handleOpenKnowledgeRelationship
        }
      />
    );
  }


  /* =======================================
     GARDEN GALLERY
  ======================================= */

  if (
    activePage ===
    'garden-gallery'
  ) {
    return (
      <>
        <GardenGallery
  sprigTipDismissed={sprigGalleryTipDismissed}
  onDismissSprigTip={() => {
    setSprigGalleryTipDismissed(true);
    try { localStorage.setItem('gom-sprig-gallery-observation-tip-dismissed', '1'); } catch { /* Optional preference. */ }
  }}
  onSavePhotoObservation={async (photoId, note) => {
    const selectedPhoto = (gardenData.galleryPhotos ?? []).find(photo => photo.id === photoId);
    if (!selectedPhoto || (gardenData.gardenNotes ?? []).some(existing =>
      (existing.photoUrls ?? []).includes(selectedPhoto.photoUrl))) return false;
    const next = {
      ...gardenData,
      gardenNotes: [...(gardenData.gardenNotes ?? []), note],
      galleryPhotos: (gardenData.galleryPhotos ?? []).map(photo => photo.id === photoId && note.photoUrls?.includes(photo.photoUrl) ? {
        ...photo,
        relationships: [...(photo.relationships ?? []), {
          targetType: 'garden-note' as const, targetId: note.id, label: note.title || 'Garden observation',
          createdAt: note.createdAt,
        }],
      } : photo),
    };
    if (!await saveGardenData(next)) return false;
    setGardenData(next);
    setJustSavedObservationId(note.id);
    handleOpenKnowledgeRecord('garden-note', note.id);
    return true;
  }}
  gardenData={
    gardenData
  }

  onGardenDataChange={
    handleGardenGalleryDataChange
  }

  onBack={() =>
    handleJourneyBack(
      'gate',
    )
  }

  onNavigate={
    handleNavigate
  }

  onOpenRelationship={
    handleOpenKnowledgeRelationship
  }
/>


        {selectedPurchase && (
          <PurchaseEditor
            purchase={
              selectedPurchase
            }

            mode="edit"

            itemType={
              selectedPurchase.itemType
            }

            itemName={
              selectedPurchase.itemName
            }

            onSave={
              purchase => {
                handleUpdatePurchase(
                  purchase,
                );

                setSelectedPurchase(
                  null,
                );
              }
            }

            onClose={() =>
              setSelectedPurchase(
                null,
              )
            }
          />
        )}
      </>
    );
  }


  /* =======================================
     GARDEN KNOWLEDGE
  ======================================= */

  if (
    activePage ===
      'garden-notes' ||
    activePage ===
      'garden-almanac' ||
    activePage ===
      'plant-reference' ||
    activePage ===
      'saved-sources'
  ) {
    const knowledgeView =
      activePage ===
      'garden-notes'
        ? 'notes' as const
        : activePage ===
          'garden-almanac'
          ? 'almanac' as const
          : activePage ===
            'plant-reference'
            ? 'reference' as const
            : 'sources' as const;


    return (
      <>
        <GardenKnowledge
          justSavedObservationId={justSavedObservationId}
          sprigSupport={justSavedSetback?.kind === 'garden-note'
            ? { id: justSavedSetback.targetId, content: renderSavedPestSupport(justSavedSetback) } : undefined}
          view={
            knowledgeView
          }

          gardenData={
            gardenData
          }

          initialRecord={
            selectedKnowledgeRecord
          }

          journeyBackLabel={
            journeyBackLabel
          }

          onJourneyBack={
            journeyBackLabel
              ? () =>
                  handleJourneyBack(
                    activePage,
                  )
              : undefined
          }

          onGardenDataChange={
            handleGardenKnowledgeDataChange
          }

          onRecordSelectionChange={
            setSelectedKnowledgeRecord
          }

          onStartInvestigation={handleStartNoteInvestigation}
          onRecordObservationHarvest={setHarvestObservationId}
          onStartObservationTrial={handleDraftObservationTrial}
          onStartObservationPlant={setPlantObservationId}
          onOpenImportSource={handleOpenImportSource}

          onNavigate={
            handleNavigate
          }

          onOpenRelationship={
            handleOpenKnowledgeRelationship
          }
        />


        {activePage === 'garden-notes' && plantObservationId && (
          <AddPlantForm
            PlantStories={gardenData.plantStories}
            observation={gardenData.gardenNotes?.find(note => note.id === plantObservationId)}
            weather={gardenData}
            onSaveWeatherHistory={handleSaveWeatherHistory}
            onAddPlan={handleAddGardenPlan}
            GrowingPlaces={gardenData.growingPlaces}
            GrowingSetups={gardenData.growingSetups}
            Ingredients={gardenData.ingredients}
            Products={gardenData.products}
            onAddPlant={plant => {
              handleAddPlant(plant, plantObservationId);
              setPlantObservationId(undefined);
            }}
            onAddGrowingPlace={handleAddGrowingPlace}
            onAddRecipe={handleAddRecipe}
            onAddIngredient={handleAddIngredient}
            onAddProduct={handleAddProduct}
            onClose={() => setPlantObservationId(undefined)}
          />
        )}

        {activePage === 'garden-notes' && harvestObservationId && (
          <AddHarvestForm
            plants={gardenData.plantStories}
            growingPlaces={gardenData.growingPlaces}
            events={gardenData.events}
            harvests={gardenData.harvests}
            products={gardenData.products ?? []}
            initialCropDescription={gardenData.gardenNotes?.find(note => note.id === harvestObservationId)
              ?.observationSubjects?.join(', ')}
            onSaveHarvest={harvest => {
              handleAddHarvest({ ...harvest, sourceObservationId: harvestObservationId });
              setHarvestObservationId(undefined);
            }}
            onClose={() => setHarvestObservationId(undefined)}
          />
        )}

        {selectedPurchase && (
          <PurchaseEditor
            purchase={
              selectedPurchase
            }

            mode="edit"

            itemType={
              selectedPurchase.itemType
            }

            itemName={
              selectedPurchase.itemName
            }

            onSave={
              purchase => {
                handleUpdatePurchase(
                  purchase,
                );

                setSelectedPurchase(
                  null,
                );
              }
            }

            onClose={() =>
              setSelectedPurchase(
                null,
              )
            }
          />
        )}
      </>
    );
  }


  /* =======================================
     CALENDAR
  ======================================= */

  if (
    activePage ===
    'calendar'
  ) {
    return (
      <>
        <Calendar
          initialWateringCheck={wateringCheckDraft}
          onWateringCheckConsumed={() => setWateringCheckDraft(undefined)}
          onSavePlace={async place => {
            const updatedGarden = {
              ...gardenData,
              growingPlaces: gardenData.growingPlaces.map(saved => saved.id === place.id ? place : saved),
            };
            if (!await saveGardenData(updatedGarden)) return false;
            setGardenData(current => ({
              ...current,
              growingPlaces: current.growingPlaces.map(saved => saved.id === place.id ? place : saved),
            }));
            return true;
          }}
          onPlantingTrial={draft => {
            handleNavigate('garden-trials');
            setPlantingTrialDraft(draft);
          }}
          onExplorePlanting={question => {
            handleNavigate('ask-sprig');
            setPlantingHelpQuestion(question);
          }}
          onOpenCompostBatch={openCompostBatch}
          onAddPlans={handleAddGardenPlans}
          onOpenWeatherReading={handleOpenWeatherReading}
          onSaveWeatherReadings={handleSaveWeatherReadings}
          gardenData={
            gardenData
          }

          initialDate={
            calendarDateToOpen
          }

          initialPlanId={
            calendarPlanIdToOpen
          }

          onDestinationConsumed={() => {
            setCalendarDateToOpen(
              null,
            );

            setCalendarPlanIdToOpen(
              null,
            );
          }}

          onAddPlan={
            handleAddGardenPlan
          }

          onUpdatePlan={
            handleUpdateGardenPlan
          }

          onRecordPlan={
            handleRecordGardenPlan
          }

          onNavigate={
            handleNavigate
          }

          onOpenPlant={
            handleOpenPlantRecord
          }

          onOpenJournalEntry={
            handleOpenJournalRecord
          }

          onOpenHarvest={
            handleOpenHarvestRecord
          }

          onOpenPurchase={
            handleOpenPurchaseRecord
          }

          onOpenGrowingPlace={
            handleOpenGrowingPlaceRecord
          }

          onOpenGrowingRecipe={
            handleOpenGrowingRecipeRecord
          }
        />


        {selectedPurchase && (
          <PurchaseEditor
            purchase={
              selectedPurchase
            }

            mode="edit"

            itemType={
              selectedPurchase.itemType
            }

            itemName={
              selectedPurchase.itemName
            }

            onSave={
              purchase => {
                handleUpdatePurchase(
                  purchase,
                );

                setSelectedPurchase(
                  null,
                );
              }
            }

            onClose={() =>
              setSelectedPurchase(
                null,
              )
            }
          />
        )}


        {isAddPlantOpen &&
          planToRecord &&
          (
            planToRecord.kind ===
              'sow' ||
            planToRecord.kind ===
              'plant' ||
            (
              planToRecord.kind ===
                'plant-out' &&
              (
                planToRecord
                  .plantStoryIds ??
                []
              ).length ===
                0 &&
              Boolean(
                planToRecord
                  .plannedPlant,
              )
            )
          ) && (
          <AddPlantForm
            PlantStories={gardenData.plantStories}
            onAddPlan={handleAddGardenPlan}
            weather={gardenData}
            onSaveWeatherHistory={handleSaveWeatherHistory}
            GrowingPlaces={
              gardenData.growingPlaces
            }

            GrowingSetups={
              gardenData.growingSetups ??
              []
            }

            Ingredients={
              gardenData.ingredients ??
              []
            }

            Products={
              gardenData.products ??
              []
            }

            planToRecord={
              planToRecord
            }

            onAddPlant={
              handleAddPlantFromPlan
            }

            onAddGrowingPlace={
              handleAddGrowingPlace
            }

            onAddIngredient={
              handleAddIngredient
            }

            onAddProduct={
              handleAddProduct
            }

            onAddRecipe={
              handleAddRecipe
            }

            onUpdateRecipe={
              handleUpdateRecipe
            }

            onDeleteRecipe={
              handleDeleteRecipe
            }

            onClose={
              handleClosePlanPlantEditor
            }
          />
        )}


        {isAddEventOpen &&
          planToRecord &&
          (
            (
              planToRecord.kind ===
                'plant-out' &&
              (
                planToRecord
                  .plantStoryIds ??
                []
              ).length >
                0
            ) ||
            planToRecord.kind ===
              'move' ||
            planToRecord.kind ===
              'feed' ||
            planToRecord.kind ===
              'treat' ||
            planToRecord.kind ===
              'garden-task' ||
            planToRecord.kind ===
              'other'
          ) && (


            <AddEventForm
            weather={gardenData}
            plantId=""

            plants={
              gardenData.plantStories
            }

            growingPlaces={
              gardenData.growingPlaces
            }

            onAddGrowingPlace={
              handleAddGrowingPlace
            }
            
            onAddRecipe={
              handleAddRecipe
            }
            
            growingSetups={
              gardenData.growingSetups ??
              []
            }

            products={
              gardenData.products ??
              []
            }
            onAddProduct={
              handleAddProduct
            }
            
            onAddPurchase={
              handleAddPurchase
            }

            planToRecord={
              planToRecord
            }

            onAddEvent={
              handleAddEventFromPlan
            }

            onClose={() => {
              setIsAddEventOpen(
                false,
              );

              setPlanToRecord(
                null,
              );
            }}
          />
        )}


        {isAddHarvestOpen &&
          planToRecord?.kind ===
            'harvest' && (
              <AddHarvestForm
              plants={
                gardenData.plantStories
              }
            
              growingPlaces={
                gardenData.growingPlaces
              }
            
              events={
                gardenData.events
              }
            
              harvests={
                gardenData.harvests
              }
            
              products={
                gardenData.products ??
                []
              }



            harvest={
              null
            }

            initialPlantStoryIds={
              harvestInitialPlantStoryIds
            }

            planToRecord={
              planToRecord
            }

            onSaveHarvest={
              handleAddHarvestFromPlan
            }

            onClose={
              handleCloseHarvestEditor
            }
          />
        )}


        {planToRecord?.kind ===
          'buy' && (
          <PurchaseEditor
            purchase={
              null
            }

            mode="new"

            itemType="other"

            itemName={
              getBuyPlanItemName(
                planToRecord,
              )
            }

            planToRecord={
              planToRecord
            }

            onSave={
              handleAddPurchaseFromPlan
            }

            onClose={() =>
              setPlanToRecord(
                null,
              )
            }
          />
        )}
      </>
    );
  }


  if (activePage === 'weather') {
    return (
      <GardenWeather
        key={selectedWeatherReadingId ?? 'weather'}
        gardenData={gardenData}
        selectedId={selectedWeatherReadingId}
        journeyBackLabel={journeyBackLabel}
        onBack={journeyBackLabel ? () => handleJourneyBack('weather') : undefined}
        onNavigate={handleNavigate}
        onSelect={handleSelectWeatherReading}
        onSave={handleSaveWeatherReadings}
        onSaveBomLink={bomWeatherUrl => handleGardenKnowledgeDataChange({ ...gardenData, bomWeatherUrl })}
        onSaveWeatherLocation={weatherLocation => handleGardenKnowledgeDataChange({ ...gardenData, weatherLocation })}
        automaticWeatherError={automaticWeatherError && Boolean(automaticWeatherLocation?.autoLoad)}
        onOpenInvestigation={handleOpenInvestigation}
      />
    );
  }

  if (activePage === 'archives') {
    return <Archives garden={gardenData} onNavigate={handleNavigate} onOpen={handleOpenKnowledgeRelationship} />;
  }

  if (activePage === 'garden-imports') {
    return (
      <GardenImports
        key={selectedGardenImport?.batchId ?? 'garden-imports'}
        gardenData={gardenData}
        selectedBatchId={selectedGardenImport?.batchId ?? null}
        initialItemId={selectedGardenImport?.itemId}
        journeyBackLabel={journeyBackLabel}
        onBack={journeyBackLabel ? () => handleJourneyBack('garden-imports') : undefined}
        onNavigate={handleNavigate}
        onSelect={handleSelectGardenImport}
        onSave={handleGardenKnowledgeDataChange}
        onOpenRecord={handleOpenKnowledgeRelationship}
      />
    );
  }

  if (activePage === 'investigations') {
    return (
      <GardenInvestigations
        key={selectedInvestigationId ?? investigationNoteId ?? 'investigations'}
        gardenData={gardenData}
        selectedId={selectedInvestigationId}
        initialNoteId={investigationNoteId}
        journeyBackLabel={journeyBackLabel}
        onBack={journeyBackLabel ? () => handleJourneyBack('investigations') : undefined}
        onNavigate={handleNavigate}
        onSelect={handleSelectInvestigation}
        onSave={handleSaveInvestigation}
        onDelete={handleDeleteInvestigation}
        onOpenImportSource={handleOpenImportSource}
        onOpenSource={handleOpenKnowledgeRelationship}
        onStartTrial={handleDraftInvestigationTrial}
      />
    );
  }


  /* =======================================
     ASK SPRIG
  ======================================= */

  if (
    activePage ===
    'ask-sprig'
  ) {
    return (
      <AskSprig
        initialHelpQuestion={plantingHelpQuestion}
        onSaveToJournal={notes => {
          handleNavigate('journal');
          setSprigJournalNotes(notes);
          setSelectedPlantId(null);
          setSelectedEventId(null);
          setSelectedGrowingPlaceId(null);
          clearLibraryRecordDestination();
          setIsAddEventOpen(true);
        }}
        gardenData={gardenData}
        onOpenEvent={handleOpenJournalRecord}
        onOpenWeatherReading={handleOpenWeatherReading}
        onNavigate={handleNavigate}
        journeyBackLabel={journeyBackLabel}
        onBack={() => handleJourneyBack('plants')}
        onOpenPlant={handleOpenPlantRecord}
        onComparePlants={plantIds => {
          rememberCurrentJourneyState();
          setComparisonPlantIds(plantIds);
          setActiveSavedComparisonId(null);
          setActivePage('comparison');
        }}
        onOpenTrial={handleOpenGardenTrialRecord}
      />
    );
  }


  /* =======================================
     SPRIG SMART
  ======================================= */

  if (
    activePage ===
    'sprig-smart'
  ) {
    return (
      <SprigSmart
      onInsightHistoryChange={sprigInsightHistory => handleGardenKnowledgeDataChange({ ...gardenData, sprigInsightHistory })}
      gardenData={
        gardenData
      }

      onNavigate={
        handleNavigate
      }

      onBack={() =>
          handleJourneyBack(
            'gate',
          )
        }

        onOpenPlant={
          handleOpenPlantRecord
        }

        onComparePlants={
          plantIds => {
            rememberCurrentJourneyState();

            setComparisonPlantIds(
              plantIds,
            );

            setActiveSavedComparisonId(
              null,
            );

            setActivePage(
              'comparison',
            );
          }
        }

        onOpenTrial={
          handleOpenGardenTrialRecord
        }

        onOpenGallery={() =>
          handleNavigate(
            'garden-gallery',
          )
        }

        onOpenCalendar={() =>
          handleNavigate(
            'calendar',
          )
        }

        onOpenHarvests={() =>
          handleNavigate(
            'harvest',
          )
        }

        onOpenJournal={() =>
          handleNavigate(
            'journal',
          )
        }
      />
    );
  }


  /* =======================================
     BACKUP
  ======================================= */

  if (
    activePage ===
    'backup'
  ) {
    return (
      <BackupRestore
        syncPanel={<GardenSyncPanel sync={gardenSync} />}
        isGardenLinked={Boolean(gardenSync.link)}
        gardenData={
          gardenData
        }

        onRestoreGarden={
          handleRestoreGarden
        }

        onNavigate={
          handleNavigate
        }
      />
    );
  }


  /* =======================================
     LIBRARY
  ======================================= */

  if (
    activePage ===
    'library'
  ) {
    return (
      <AppLibrary
        purchases={
          gardenData.purchases ??
          []
        }

        recipes={
          gardenData.growingSetups ??
          []
        }

        ingredients={
          gardenData.ingredients ??
          []
        }

        products={
          gardenData.products ??
          []
        }

        plants={
          gardenData.plantStories
        }

        growingPlaces={
          gardenData.growingPlaces
        }

        initialRecipeId={
          libraryRecordToOpen
            .recipeId
        }

        initialIngredientId={
          libraryRecordToOpen
            .ingredientId
        }

        initialProductId={
          libraryRecordToOpen
            .productId
        }

        initialView={
          libraryViewToOpen
        }

        journeyBackLabel={
          journeyBackLabel
        }

        onJourneyBack={
          journeyBackLabel
            ? () =>
                handleJourneyBack(
                  'library',
                )
            : undefined
        }

        onAddRecipe={
          handleAddRecipe
        }

        onUpdateRecipe={
          handleUpdateRecipe
        }

        onDeleteRecipe={
          handleDeleteRecipe
        }

        onAddIngredient={
          handleAddIngredient
        }

        onUpdateIngredient={
          handleUpdateIngredient
        }

        onDeleteIngredient={
          handleDeleteIngredient
        }

        onAddProduct={
          handleAddProduct
        }

        onUpdateProduct={
          handleUpdateProduct
        }

        onDeleteProduct={
          handleDeleteProduct
        }

        onAddPurchase={
          handleAddPurchase
        }

        onUpdatePurchase={
          handleUpdatePurchase
        }

        onOpenGrowingPlace={
          handleOpenGrowingPlaceRecord
        }

        onOpenPlant={
          handleOpenPlantRecord
        }

        onNavigate={
          handleNavigate
        }
      />
    );
  }


  /* =======================================
     GATE / TODAY
  ======================================= */

  return (
    <>
      <Gate
        onPlanWateringCheck={openWateringCheck}
        gardenerNickname={gardenerNickname}
        firstPlantMoment={renderFirstSprigPlant('gate')}
        onOpenCompostBatch={openCompostBatch}
        onOpenSetbackEvent={handleOpenJournalRecord}
        onOpenSetbackNote={id => handleOpenKnowledgeRecord('garden-note', id)}
        onInsightHistoryChange={sprigInsightHistory => handleGardenKnowledgeDataChange({ ...gardenData, sprigInsightHistory })}
        gardenData={
          gardenData
        }

        onOpenPlant={
          handleOpenPlantRecord
        }

        onOpenTrial={
          handleOpenGardenTrialRecord
        }

        onComparePlants={
          plantIds => {
            rememberCurrentJourneyState();

            setComparisonPlantIds(
              plantIds,
            );

            setActiveSavedComparisonId(
              null,
            );

            setActivePage(
              'comparison',
            );
          }
        }

        onOpenPlan={
          handleOpenCalendarPlanRecord
        }

        onAddPlant={() => {
          setPlanToRecord(
            null,
          );

          setIsAddPlantOpen(
            true,
          );
        }}

        onAddEntry={() => {
          setSelectedPlantId(
            null,
          );

          setSelectedEventId(
            null,
          );

          setSelectedGrowingPlaceId(
            null,
          );

          clearLibraryRecordDestination();

          setIsAddEventOpen(
            true,
          );
        }}

        onRecordHarvest={() => handleOpenNewHarvest()}
        onOpenHarvest={handleOpenHarvestRecord}
        onQuickObservation={() => setIsQuickObservationOpen(true)}

        onNavigate={
          handleNavigate
        }
      />

      {isQuickObservationOpen && (
        <QuickObservationForm
          onClose={() => setIsQuickObservationOpen(false)}
          onSave={async (note: GardenNote) => {
            const next = { ...gardenData, gardenNotes:[...(gardenData.gardenNotes ?? []), note] };
            if (!await saveGardenData(next)) return false;
            setGardenData(next);
            setIsQuickObservationOpen(false);
            setJustSavedObservationId(note.id);
            registerSavedSetback(next, 'garden-note', note.id);
            handleOpenKnowledgeRecord('garden-note', note.id);
            return true;
          }}
        />
      )}

      {isAddHarvestOpen && (
        <AddHarvestForm
          quick
          plants={gardenData.plantStories}
          growingPlaces={gardenData.growingPlaces}
          events={gardenData.events}
          harvests={gardenData.harvests}
          products={gardenData.products ?? []}
          onSaveHarvest={async harvest => {
            const next = gardenWithNewHarvest(harvest);
            if (!await saveGardenData(next)) throw new Error('Harvest not saved');
            setGardenData(next);
            if (harvest.quality === 'poor') registerSavedSetback(next, 'poor-harvest', harvest.id);
            setJustSavedHarvestId(harvest.id);
            setSprigHarvestDismissed(undefined);
            handleCloseHarvestEditor();
            handleOpenHarvestRecord(harvest.id, true);
          }}
          onClose={handleCloseHarvestEditor}
        />
      )}



      {isAddPlantOpen && (
        <AddPlantForm
          PlantStories={gardenData.plantStories}
          onAddPlan={handleAddGardenPlan}
          weather={gardenData}
          onSaveWeatherHistory={handleSaveWeatherHistory}
          GrowingPlaces={
            gardenData.growingPlaces
          }

          GrowingSetups={
            gardenData.growingSetups ??
              []
          }

          Ingredients={
            gardenData.ingredients ??
              []
          }

          Products={
            gardenData.products ??
              []
          }

          onAddPlant={
            handleAddPlant
          }

          onAddPlantWithSplit={
            handleAddPlantWithSplit
          }

          onAddGrowingPlace={
            handleAddGrowingPlace
          }

          onAddIngredient={
            handleAddIngredient
          }

          onAddProduct={
            handleAddProduct
          }

          onAddRecipe={
            handleAddRecipe
          }

          onUpdateRecipe={
            handleUpdateRecipe
          }

          onDeleteRecipe={
            handleDeleteRecipe
          }

          onClose={() =>
            setIsAddPlantOpen(
              false,
            )
          }
        />
      )}


      {isAddEventOpen && (
        <AddEventForm
          weather={gardenData}
          plantId=""

          plants={
            gardenData.plantStories
          }

          growingPlaces={
            gardenData.growingPlaces
          }

          onAddGrowingPlace={
            handleAddGrowingPlace
          }
          
          onAddRecipe={
            handleAddRecipe
          }
          
          growingSetups={
            gardenData.growingSetups ??
            []
          }

          products={
            gardenData.products ??
            []
          }
          onAddProduct={
            handleAddProduct
          }
          
          onAddPurchase={
            handleAddPurchase
          }

          onAddEvent={
            handleAddEvent
          }

          onAddHarvest={
            plantStoryIds => {
              setIsAddEventOpen(
                false,
              );

              handleNavigate(
                'harvest',
              );

              handleOpenNewHarvest(
                plantStoryIds,
                false,
              );
            }
          }

          onClose={() =>
            setIsAddEventOpen(
              false,
            )
          }
        />
      )}


      {isAddRecipeOpen && (
        <AddRecipeForm
          ingredients={
            gardenData.ingredients ??
              []
          }

          products={
            gardenData.products ??
              []
          }

          growingSetups={
            gardenData.growingSetups ??
              []
          }

          onAddRecipe={
            handleAddRecipe
          }

          onAddIngredient={
            handleAddIngredient
          }

          onAddProduct={
            handleAddProduct
          }

          onAddPurchase={
            handleAddPurchase
          }

          onClose={() =>
            setIsAddRecipeOpen(
              false,
            )
          }
        />
      )}
    </>
  );
}


function App() {
  const [legacyNickname, setLegacyNickname] = useState(readGardenNickname);
  const consumeLegacyNickname = useCallback(() => {
    persistGardenNickname('');
    setLegacyNickname('');
  }, []);
  const [displayedNickname, setDisplayedNickname] = useState(legacyNickname);

  return (
    <GardenNicknameContext.Provider value={displayedNickname}>
      <AppContent legacyNickname={legacyNickname} reportNickname={setDisplayedNickname} consumeLegacyNickname={consumeLegacyNickname} />
    </GardenNicknameContext.Provider>
  );
}

export default App;
