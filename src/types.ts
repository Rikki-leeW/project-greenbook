import type { GardenMapFeature, MapPoint } from './data/gardenMap';

export interface MapFootprint {
  outline?: MapPoint[];
  shape: 'rectangle' | 'round';
  width: number;
  height: number;
}

export type LayoutBoundary =
  | { shape: 'rectangle' | 'square' | 'circle' | 'triangle' }
  | { shape: 'custom'; points: { x: number; y: number }[] };

export type PlantStatus =
  | 'planned'
  | 'growing'
  | 'harvesting'
  | 'finished'
  | 'failed';

export type GrowingPlaceKind =
  | 'garden-area'
  | 'garden-bed'
  | 'raised-bed'
  | 'pot'
  | 'grow-bag'
  | 'planter-box'
  | 'greenhouse'
  | 'cold-frame'
  | 'shade-house'
  | 'deck'
  | 'patio'
  | 'balcony'
  | 'courtyard'
  | 'grass-area'
  | 'retaining-wall'
  | 'rock-wall'
  | 'orchard'
  | 'food-forest'
  | 'herb-garden'
  | 'flower-garden'
  | 'vine'
  | 'compost-area'
  | 'nursery-area'
  | 'indoor'
  | 'windowsill'
  | 'other';

export type GrowingGroundType =
  | 'my-own-blend'
  | 'potting-mix'
  | 'top-soil'
  | 'seed-raising-mix'
  | 'native-soil'
  | 'native-clay'
  | 'loam'
  | 'sandy-soil'
  | 'silty-soil'
  | 'chalky-soil'
  | 'rocky-soil'
  | 'peat-soil'
  | 'raised-bed-mix'
  | 'compost-based-mix'
  | 'soilless-mix'
  | 'hugelkultur'
  | 'layered-bed'
  | 'imported-topsoil'
  | 'coco-coir'
  | 'peat-moss'
  | 'sphagnum-moss'
  | 'pine-needles'
  | 'straw'
  | 'hydroponic'
  | 'aquaponic'
  | 'homemade-blend'
  | 'something-else'
  | 'not-sure';

export type GrowingGroundMethod =
  | 'existing-ground'
  | 'dug-and-improved'
  | 'no-dig'
  | 'layered-bed'
  | 'hugelkultur'
  | 'filled-raised-bed'
  | 'container-mix'
  | 'seed-raising-mix'
  | 'wicking-bed'
  | 'hydroponic'
  | 'aquaponic'
  | 'kratky'
  | 'nft'
  | 'deep-water-culture'
  | 'ebb-and-flow'
  | 'aeroponic'
  | 'mushroom-kit'
  | 'container-pot'
  | 'grow-bag-system'
  | 'custom-blend'
  | 'something-else';

export type GardenAspect =
  | 'north'
  | 'north-east'
  | 'east'
  | 'south-east'
  | 'south'
  | 'south-west'
  | 'west'
  | 'north-west';

export type SunlightLevel =
  | 'full-sun'
  | 'mostly-sun'
  | 'part-sun'
  | 'dappled-light'
  | 'mostly-shade'
  | 'deep-shade'
  | 'mixed';

export type ShelterLevel =
  | 'very-exposed'
  | 'some-shelter'
  | 'well-sheltered'
  | 'fully-protected'
  | 'changes-with-season'
  | 'not-sure';

export type IngredientCategory =
  | 'compost'
  | 'manure'
  | 'organic-matter'
  | 'minerals'
  | 'aeration'
  | 'water-retention'
  | 'amendments'
  | 'fertiliser'
  | 'biological-additives'
  | 'ph-adjusters'
  | 'structure-bulk'
  | 'growing-medium'
  | 'mulch'
  | 'other';

export interface Ingredient {
  id: string;
  name: string;
  category?: IngredientCategory;
  customCategoryLabel?: string;
  basedOnIngredientId?: string;
  manufacturer?: string;
  source?: string;
  notes?: string;
  photoUrls?: string[];
  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;
  isFavourite?: boolean;
  rating?: 1 | 2 | 3 | 4 | 5;
  isArchived?: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export type GardenProductCategory =
  | 'fertiliser'
  | 'soil-conditioner'
  | 'wetting-agent'
  | 'pest-treatment'
  | 'disease-treatment'
  | 'weed-treatment'
  | 'biological-treatment'
  | 'root-treatment'
  | 'plant-tonic'
  | 'growing-medium'
  | 'mulch'
  | 'seed-treatment'
  | 'cleaning-product'
  | 'other';

export interface GardenProduct {
  id: string;
  name: string;
  category?: GardenProductCategory;
  customCategoryLabel?: string;
  brand?: string;
  productName?: string;
  notes?: string;
  photoUrls?: string[];
  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;
  isFavourite?: boolean;
  rating?: 1 | 2 | 3 | 4 | 5;
  isArchived?: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export type GrowingSetupCategory =
  | 'own-mix'
  | 'bought-mix'
  | 'ground-type'
  | 'growing-system';

export interface GrowingSetup {
  id: string;
  name: string;
  category: GrowingSetupCategory;
  basedOnRecipeId?: string;
  isFavourite?: boolean;
  rating?: 1 | 2 | 3 | 4 | 5;
  isArchived?: boolean;
  archivedAt?: string;
  ingredientIds?: string[];

  recipeComponents?: Array<{
    sourceType:
      | 'ingredient'
      | 'product'
      | 'growing-setup';

    sourceId: string;

    quantity?: number;

    unit?:
      | 'part'
      | 'litre'
      | 'millilitre'
      | 'kilogram'
      | 'gram'
      | 'handful'
      | 'scoop'
      | 'other';

    customUnitLabel?: string;
  }>;

  brand?: string;
  productName?: string;
  groundType?: GrowingGroundType;
  growingSystemType?: GrowingGroundMethod;
  notes?: string;
  photoUrls?: string[];
  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;
  createdAt: string;
  updatedAt?: string;
}

export type PlaceGrowingMode = 'ground' | 'containers' | 'both';

export interface GrowingPlace {
  id: string;
  plantingConditions?: {
    reviewedMoveId?: string;
    growingMode?: PlaceGrowingMode;
    plantableAreaM2?: number;
    containerSpace?: 'compact' | 'roomy' | 'mixed';
    containerDrainage?: 'free-draining' | 'stays-wet';
    directSun?: 'morning' | 'midday' | 'afternoon' | 'morning-midday' | 'morning-afternoon' | 'midday-afternoon' | 'all-day' | 'dappled' | 'none' | 'varies';
    directSunHours?: number;
    space?: 'compact' | 'roomy' | 'mixed';
    drainage?: 'free-draining' | 'stays-wet';
    water?: 'regular' | 'limited';
  };
  mapPosition?: { x: number; y: number };
  mapFootprint?: MapFootprint;
  mapAreaId?: string;
  mapParentPlaceId?: string;
  mapColor?: string
  mapHidden?: boolean
  mapDimensionsCm?: { width?: number; length?: number; depth?: number; diameter?: number };
  layoutMarkers?: { id: string; label: string; kind: 'plant' | 'orchard' | 'forage' | 'trellis' | 'building' | 'round' | 'text'; plantId?: string; x: number; y: number; size?: number; color?: string; seedBatch?: boolean; footprint?: MapFootprint; rowId?: string; spread?: { x: number; y: number }[] }[];
  layoutStrokes?: { id: string; color: string; points: { x: number; y: number }[] }[];
  layoutBoundary?: LayoutBoundary;
  layoutMapFeatures?: GardenMapFeature[];
  physicalMoves?: { id: string; date: string; location: string }[];
  name: string;
  kind: GrowingPlaceKind;
  customKindLabel?: string;
  growingSetupId?: string;
  aspect?: GardenAspect;
  sunlight?: SunlightLevel;
  shelter?: ShelterLevel;
  notes?: string;
  photoUrls?: string[];
  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;
  createdAt: string;
  updatedAt?: string;
}

export type PurchaseItemType =
  | 'ingredient'
  | 'growing-setup'
  | 'plant'
  | 'seed'
  | 'seedling'
  | 'fertiliser'
  | 'product'
  | 'container'
  | 'equipment'
  | 'other';

export type PurchaseUnit =
  | 'each'
  | 'packet'
  | 'bag'
  | 'box'
  | 'tray'
  | 'litre'
  | 'millilitre'
  | 'kilogram'
  | 'gram'
  | 'metre'
  | 'other';

export interface PurchaseRecord {
  id: string;
  itemType: PurchaseItemType;
  itemId?: string;
  itemName: string;
  date: string;
  supplier?: string;
  brand?: string;
  pricePaid: number;
  currency?: string;
  quantity?: number;
  unit?: PurchaseUnit;
  packageSize?: number;
  packageUnit?: PurchaseUnit;
  reusable?: boolean;
  expectedUses?: number;
  notes?: string;
  photoUrls?: string[];
  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;
  createdAt: string;
  updatedAt?: string;
}

export type CostAllocationTargetType =
  | 'plant'
  | 'growing-setup'
  | 'growing-place'
  | 'harvest'
  | 'garden-trial'
  | 'other';

export interface CostAllocation {
  id: string;
  purchaseId: string;
  targetType: CostAllocationTargetType;
  targetId: string;
  quantityUsed?: number;
  unit?: PurchaseUnit;
  allocatedCost?: number;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export type StartMethod =
  | 'seed'
  | 'seedling'
  | 'cutting'
  | 'sucker'
  | 'seed-potato'
  | 'tuber'
  | 'bulb'
  | 'rhizome'
  | 'division'
  | 'bought-plant'
  | 'spores'
  | 'mushroom-spawn'
  | 'mushroom-kit'
  | 'other';

export type SeedlingFloweringState =
  | 'yes'
  | 'no'
  | 'not-sure';

export type PlantOriginType =
  | 'bought'
  | 'saved-from-garden'
  | 'propagated-from-plant'
  | 'gifted'
  | 'swapped'
  | 'found-or-existing'
  | 'unknown'
  | 'other';

export type GrowingSpaceType =
  | 'garden-bed'
  | 'in-ground'
  | 'pot'
  | 'grow-bag'
  | 'greenhouse'
  | 'hanging-basket'
  | 'indoor'
  | 'other';

export interface GrowingSpace {
  id: string;
  name: string;
  type: GrowingSpaceType;
  notes?: string;
}

export type PlantHarvestTimingUnit =
  | 'days'
  | 'weeks'
  | 'months';

/*
 * What the gardener's expected timing means.
 *
 * maturity-window:
 * A finite crop is expected to be ready
 * somewhere within the recorded range.
 *
 * production-start:
 * The recorded range describes when an
 * ongoing producer is expected to begin
 * producing. Its productive life may then
 * continue beyond that range.
 *
 * Existing Plant Stories without this field
 * remain valid and are treated as legacy
 * harvest timing until the gardener edits
 * or confirms them.
 */
export type PlantHarvestTimingMode =
  | 'maturity-window'
  | 'production-start';

export interface PlantGrowingHistoryEntry {
  id: string;
  startedDate: string;
  endedDate?: string;
  growingPlaceId?: string;
  growingSetupId?: string;
  growingSetupIds?: string[];
  gardenEventId?: string;
  notes?: string;
}

/* =======================================
   SPRIG PHOTOGRAPH CONTEXT
======================================= */

export type SprigPhotoPurpose =
  | 'observation'
  | 'progress'
  | 'problem'
  | 'harvest'
  | 'setup'
  | 'reference'
  | 'other';

export interface SprigPhotoMetadata {
  /*
   * Stable photograph identity.
   *
   * New photographs receive an id when they
   * enter Sprig. Older photographs do not
   * need to be migrated immediately because
   * photoUrl provides a compatibility bridge.
   */
  photoId?: string;

  /*
   * The actual stored photograph this
   * metadata belongs to.
   *
   * Keeping this alongside photoId means
   * older Plant Stories can safely gain rich
   * metadata without rewriting their existing
   * photograph storage.
   */
  photoUrl?: string;

  /*
   * The date the photograph was actually
   * taken.
   */
  photoDate?: string;

  /*
   * Time is optional because many older
   * photographs will never have it.
   */
  photoTime?: string;

  /*
   * Gardener-written photograph context.
   */
  title?: string;

  notes?: string;

  tags?: string[];

  /*
   * Optional human classification.
   *
   * Sprig should never require this merely
   * to save a photograph.
   */
  purpose?: SprigPhotoPurpose;

  /*
   * Provenance retained when available.
   */
  originalFileName?: string;
  originalCapturedAt?: string;
  originalCaptureOffset?: string;
  originalFingerprint?: string;
  importSource?: GardenImportSource;

  /*
   * When this photograph entered Sprig,
   * separate from when it was taken.
   */
  addedAt?: string;
}

export interface PlantStory {
  id: string;
  plantName: string;
  variety?: string;
  displayName: string;
  personality?: string;
  basedOnPlantStoryId?: string;
  isFavourite?: boolean;
  isArchived?: boolean;
  archivedAt?: string;
  completedAt?: string;
  updatedAt?: string;
  /*
   * quantity remains the amount this Plant Story began with.
   * currentQuantity tracks the living/currently followed amount
   * without rewriting that beginning.
   */
  quantity?: number;
  currentQuantity?: number;
  parentPlantStoryId?: string;
  createdByLineageEventId?: string;
  startMethod: StartMethod;
  seedSowingLocation?: 'direct' | 'elsewhere' | 'unknown';
  customStartMethodLabel?: string;
  /*
   * Reusable Growing Setup records that describe how the starting
   * material was handled (for example a seed snail, snaplock bag,
   * propagation tray or jar of water). This is distinct from what
   * the Plant Story started from.
   */
  startingGrowingSetupIds?: string[];
  seedPotatoEyeCount?: number;
  seedlingFloweringState?: SeedlingFloweringState;
  sownDate?: string;
  plantedDate: string;
  plantedOutDate?: string;
  enteredDate: string;
  originType?: PlantOriginType;
  source?: string;
  originPurchaseId?: string;
  originPlantStoryId?: string;
  customOriginLabel?: string;
  status: PlantStatus;
  currentGrowingSpaceId?: string;
  previousGrowingSpaceIds?: string[];
  currentGrowingSetupId?: string;
  previousGrowingSetupIds?: string[];
  currentGrowingSetupIds?: string[];
  previousGrowingSetupIdsV2?: string[];
  currentGrowingPlaceId?: string;
  previousGrowingPlaceIds?: string[];
  growingHistory?: PlantGrowingHistoryEntry[];
  notes?: string;
  photoUrls?: string[];

  /*
   * Legacy date array retained for backwards
   * compatibility with existing Plant Stories.
   *
   * New richer metadata is stored in
   * photoMetadata using the same photograph
   * index.
   */
  photoDates?: Array<string | undefined>;

  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;

  /*
   * Expected timing is stored as normalized
   * days so Garden of Mine can calculate and
   * compare it consistently.
   *
   * harvestTimingMode records what those
   * numbers actually mean. This prevents an
   * expected start of cucumber production
   * being misrepresented as the cucumber's
   * entire harvest window.
   */
  expectedHarvestDaysMin?: number;
  expectedHarvestDaysMax?: number;
  harvestTimingInputUnit?: PlantHarvestTimingUnit;
  harvestTimingMode?: PlantHarvestTimingMode;

  /*
   * Optional expected productive duration.
   *
   * This belongs primarily to ongoing
   * producers. It is deliberately optional:
   * the gardener should not have to invent
   * an answer merely to create a Plant Story.
   *
   * Like expected harvest timing, the stored
   * value is normalized to days while the
   * input unit preserves how the gardener
   * naturally entered it.
   */
  expectedProductionDaysMin?: number;
  expectedProductionDaysMax?: number;
  productionDurationInputUnit?: PlantHarvestTimingUnit;

  harvestTimingReference?: {
    sourceType:
      | 'sown'
      | 'planted'
      | 'planted-out'
      | 'purchased'
      | 'garden-event'
      | 'custom-date';

    eventId?: string;
    customDate?: string;
    customLabel?: string;
  };

  tags?: string[];
}

export type PlantStoryLineageEventKind =
  | 'quantity-change'
  | 'split';

export type PlantStoryLineageAllocationOutcome =
  | 'plant-story'
  | 'failed';

export interface PlantStoryLineageAllocation {
  id: string;
  quantity: number;
  outcome: PlantStoryLineageAllocationOutcome;
  descendantPlantStoryId?: string;
  label?: string;
  growingPlaceId?: string;
  growingSetupIds?: string[];
  notes?: string;
}

/*
 * A durable account of a batch changing quantity or branching.
 * This is not a second Plant type. Plant Stories remain the
 * living records; this record preserves the factual transition.
 */
export interface PlantStoryLineageEvent {
  id: string;
  kind: PlantStoryLineageEventKind;
  sourcePlantStoryId: string;
  date: string;
  quantityBefore: number;
  quantityAfter: number;
  allocations: PlantStoryLineageAllocation[];
  notes?: string;
  createdAt: string;
}

export type EventType =
  | 'planted'
  | 'transplanted'
  | 'sprouted'
  | 'watered'
  | 'fed'
  | 'moved'
  | 'hilled'
  | 'pruned'
  | 'treated'
  | 'weather'
  | 'observation'
  | 'photo'
  | 'harvest'
  | 'note';

export type GrowingPlaceScope =
  | 'none'
  | 'single'
  | 'multiple'
  | 'entire-garden';

export type PlantScope =
  | 'none'
  | 'single'
  | 'multiple'
  | 'category'
  | 'all-plants';

/*
 * A Move or Transplant can change the
 * conditions a Plant Story is currently
 * growing in.
 *
 * These values belong to the Garden Event
 * because the event is the historical fact
 * that explains when and why the Plant
 * Story's current state changed.
 */
export type GardenEventGrowingChange =
  | 'growing-place'
  | 'growing-setup'
  | 'both';

export type GardenEventTransplantKind =
  | 'potted-up'
  | 'container-to-ground'
  | 'ground-to-container'
  | 'place-to-place'
  | 'other';

export interface GardenEventPlantGrowingTransition {
  plantStoryId: string;
  fromGrowingPlaceId?: string;
  toGrowingPlaceId?: string;
  fromGrowingSetupIds?: string[];
  toGrowingSetupIds?: string[];
}

export interface GardenEvent {
  id: string;
  date: string;
  includeWeather?: boolean;
  historicalWeather?: HistoricalWeatherDay;
  type: EventType;
  activityTypes?: EventType[];
  title: string;
  notes?: string;
  importSource?: GardenImportSource;

  /*
   * Real Product relationships used for
   * fertilising, treating, transplanting or
   * any other garden intervention.
   *
   * productUsed remains as the gardener's
   * original free-text escape hatch for
   * things that are not saved Products.
   */
  productIds?: string[];
  productUsed?: string;

  /*
   * Optional context for a treatment.
   * This deliberately preserves the
   * gardener's own wording rather than
   * trying to turn a symptom into a
   * diagnosis.
   */
  treatmentReason?: string;

  photoUrls?: string[];

  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;

  originatingKnowledgeNoteId?: string;

  /*
   * General location relationship for the
   * Moment itself.
   */
  growingPlaceScope?: GrowingPlaceScope;
  growingPlaceIds?: string[];

  /*
   * Structured growing-state provenance.
   *
   * Moved normally changes Growing Place.
   * Transplanted may change Growing Place,
   * Growing Setup, or both.
   *
   * "From" values preserve what was true
   * immediately before the event. "To"
   * values preserve what became true.
   */
  growingChange?: GardenEventGrowingChange;

  fromGrowingPlaceId?: string;
  toGrowingPlaceId?: string;

  fromGrowingSetupIds?: string[];
  toGrowingSetupIds?: string[];

  /*
   * The gardener's real-world description of
   * the transplant. This is recorded rather
   * than inferred later from relationship IDs.
   */
  transplantKind?: GardenEventTransplantKind;
  customTransplantLabel?: string;

  /*
   * Per-Plant Story before → after provenance.
   *
   * A shared Moment may affect Plant Stories
   * that began in different places or setups.
   * These transitions preserve each story's
   * own starting context while keeping the
   * intervention as one historical Moment.
   *
   * The singular fields above remain for
   * backwards compatibility and for older
   * single-Plant Moments.
   */
  plantGrowingTransitions?: GardenEventPlantGrowingTransition[];

  plantScope?: PlantScope;
  plantStoryIds: string[];
  plantCategory?: string;
}

export type HarvestType =
  | 'first'
  | 'regular'
  | 'main'
  | 'secondary'
  | 'final'
  | 'other';

export type HarvestQuality =
  | 'poor'
  | 'fair'
  | 'good'
  | 'excellent';

export type HarvestPlantOutcome =
  | 'still-producing'
  | 'more-expected'
  | 'main-harvest-complete'
  | 'finished'
  | 'no-change'
  | 'not-sure'
  | 'other';

export type HarvestMeasurementUnit =
  | 'gram'
  | 'kilogram'
  | 'millilitre'
  | 'litre'
  | 'centimetre'
  | 'inch'
  | 'bunch'
  | 'handful'
  | 'basket'
  | 'container'
  | 'other';

export interface HarvestRecord {
  id: string;
  cropDescription?: string;
  sourceObservationId?: string;
  growingPlaceId?: string;
  plantStoryIds: string[];
  date: string;
  harvestType?: HarvestType;
  customHarvestTypeLabel?: string;
  count?: number;
  measurementAmount?: number;
  measurementUnit?: HarvestMeasurementUnit;
  customMeasurementUnitLabel?: string;
  plantOutcome?: HarvestPlantOutcome;
  customPlantOutcomeLabel?: string;
  quality?: HarvestQuality;
  notes?: string;
  photoUrls?: string[];
  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;
  createdAt: string;
  updatedAt?: string;
}

export type GardenPlanKind =
  | 'sow'
  | 'plant'
  | 'plant-out'
  | 'move'
  | 'feed'
  | 'treat'
  | 'harvest'
  | 'buy'
  | 'garden-task'
  | 'other';

export type GardenPlanStatus =
  | 'planned'
  | 'recorded'
  | 'not-done';

export interface PlannedPlantDetails {
  seedSowingLocation?: PlantStory["seedSowingLocation"];
  plantName?: string;
  variety?: string;
  quantity?: number;
  startMethod?: StartMethod;
  customStartMethodLabel?: string;
}

export type GardenPlanTimingReference =
  | 'sown'
  | 'planted'
  | 'planted-out';

export type GardenPlanTimingKnowledgeSource =
  | 'gardener'
  | 'sprig-history'
  | 'reference'
  | 'unknown';

export interface GardenPlanTimingAssumption {
  referenceType: GardenPlanTimingReference;
  daysMin?: number;
  daysMax?: number;
  knowledgeSource?: GardenPlanTimingKnowledgeSource;
  evidenceCount?: number;
}

export interface GardenPlanScheduleChange {
  fromDate: string;
  fromEndDate?: string;
  toDate: string;
  toEndDate?: string;
  changedAt: string;
}

export type GardenPlanResultRecordType =
  | 'plant-story'
  | 'garden-event'
  | 'harvest'
  | 'purchase';

export interface GardenPlanResult {
  recordType: GardenPlanResultRecordType;
  recordId: string;
  recordedAt: string;
}

export interface GardenPlan {
  id: string;
  referencePlantStoryId?: string;
  title: string;
  kind: GardenPlanKind;
  customKindLabel?: string;
  notes?: string;
  date: string;
  endDate?: string;
  plantStoryIds?: string[];
  growingPlaceIds?: string[];
  growingSetupIds?: string[];
  plannedPlant?: PlannedPlantDetails;
  timingAssumption?: GardenPlanTimingAssumption;
  status: GardenPlanStatus;
  scheduleHistory?: GardenPlanScheduleChange[];
  results?: GardenPlanResult[];
  originatingKnowledgeNoteId?: string;
  createdAt: string;
  updatedAt?: string;
}

export type ComparisonRecordType =
  | 'plant-story'
  | 'growing-place'
  | 'growing-setup';

export interface ComparisonItem {
  recordType: ComparisonRecordType;
  recordId: string;
}

export interface SavedComparison {
  id: string;
  name: string;
  items: ComparisonItem[];
  createdAt: string;
  updatedAt?: string;
}

export type KnowledgeRelationshipTargetType =
  | 'plant-story'
  | 'garden-event'
  | 'harvest'
  | 'plan'
  | 'growing-place'
  | 'growing-setup'
  | 'ingredient'
  | 'product'
  | 'purchase'
  | 'garden-note'
  | 'plant-reference'
  | 'saved-source'
  | 'comparison'
  | 'garden-trial'
  | 'investigation'
  | 'weather-reading';

export interface KnowledgeRelationship {
  targetType: KnowledgeRelationshipTargetType;
  targetId: string;
  label?: string;
  createdAt?: string;
}

export type GardenNoteOrigin =
  | 'sprig-note'
  | 'imported-text';

export type KnowledgePlacementDestinationType =
  | 'garden-note'
  | 'plant-reference'
  | 'saved-source'
  | 'garden-event'
  | 'plan'
  | 'existing-record';

export interface KnowledgePlacement {
  id: string;
  excerpt: string;
  destinationType: KnowledgePlacementDestinationType;
  destinationId?: string;
  destinationLabel?: string;
  placedAt: string;
}

export interface GardenNote {
  id: string;
  title?: string;
  body: string;
  kind?: 'observation';
  observationUpdates?: Array<{ id: string; date: string; body: string; photoUrls?: string[]; plantStoryIds?: string[] }>;
  observationSubjects?: string[];
  importSource?: GardenImportSource;

  /*
   * Gardener-created filing label.
   * Optional and deliberately open-ended.
   */
  category?: string;

  noteDate?: string;
  observationDateContext?: { kind: 'estimate' | 'recollection' | 'inference'; text: string };
  origin: GardenNoteOrigin;
  originalBody?: string;
  sourceLabel?: string;
  sourceUrl?: string;
  relationships?: KnowledgeRelationship[];
  placements?: KnowledgePlacement[];
  photoUrls?: string[];
  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;
  createdAt: string;
  updatedAt?: string;
}

export type SavedKnowledgeSourceKind =
  | 'website'
  | 'facebook'
  | 'chatgpt'
  | 'person'
  | 'nursery'
  | 'book'
  | 'video'
  | 'screenshot'
  | 'other';

export interface SavedKnowledgeSource {
  id: string;
  title: string;
  kind: SavedKnowledgeSourceKind;
  customKindLabel?: string;

  /*
   * Gardener-created filing label.
   * This is separate from the source kind.
   */
  category?: string;

  sourceName?: string;
  url?: string;
  excerpt?: string;
  notes?: string;
  savedDate?: string;
  relationships?: KnowledgeRelationship[];
  photoUrls?: string[];
  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;
  createdAt: string;
  updatedAt?: string;
}

export type GardenReferenceSubjectType =
  | 'plant-crop'
  | 'product'
  | 'pest-problem'
  | 'other';

export type PlantReferenceTopic =
  | 'planting-timing'
  | 'watering'
  | 'sun-position'
  | 'feeding'
  | 'harvesting'
  | 'growing-behaviour'
  | 'pests-problems'
  | 'other';

export interface PlantReference {
  id: string;

  /*
   * Broad Garden Reference subject architecture.
   */
  subjectType?: GardenReferenceSubjectType;
  subjectId?: string;
  subjectLabel?: string;
  customSubjectTypeLabel?: string;

  /*
   * Required for compatibility with older Sprig records.
   * Non-plant Garden References store an empty string.
   */
  plantName: string;

  variety?: string;

  title?: string;
  topic?: PlantReferenceTopic;
  customTopicLabel?: string;

  knowledge?: string;
  notes?: string;

  aliases?: string[];
  referenceDate?: string;
  photoUrls?: string[];
  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;
  sourceIds?: string[];
  relationships?: KnowledgeRelationship[];
  createdAt: string;
  updatedAt?: string;
}

export type GardenTrialStatus =
  | 'active'
  | 'completed'
  | 'set-aside';

export interface InvestigationHypothesis {
  id: string;
  description: string;
}

export interface InvestigationEvidence {
  id: string;
  source: KnowledgeRelationship;
  stance: 'supports' | 'challenges' | 'context';
  hypothesisId?: string;
  note?: string;
}

export type InvestigationFindingConfidence = 'inconclusive' | 'suspected' | 'confirmed';

export interface InvestigationFinding {
  id: string;
  recordedAt: string;
  kind: 'finding' | 'conclusion' | 'reopened';
  body: string;
  confidence?: InvestigationFindingConfidence;
}

export interface GardenInvestigation {
  id: string;
  title: string;
  question: string;
  status: 'open' | 'concluded';
  hypotheses: InvestigationHypothesis[];
  evidence: InvestigationEvidence[];
  openQuestions: string;
  plantStoryIds: string[];
  findings: InvestigationFinding[];
  suggestedSignalKey?: string;
  importSource?: GardenImportSource;
  createdAt: string;
  updatedAt: string;
}

export type GardenTrialResult =
  | 'clear'
  | 'mixed'
  | 'inconclusive'
  | 'interrupted';

export type GardenTrialTimingUnit =
  | 'days'
  | 'weeks'
  | 'months';

export interface GardenTrialObservation {
  id: string;
  date: string;
  body: string;
  photoUrls?: string[];
  photoDates?: Array<string | undefined>;
  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;
  createdAt: string;
  updatedAt?: string;
}

export type GardenTrialComparisonGroupRole =
  | 'baseline'
  | 'changed'
  | 'comparison';

export interface GardenTrialComparisonGroup {
  id: string;
  label: string;
  role: GardenTrialComparisonGroupRole;
  plantStoryIds: string[];
}

export interface GardenTrial {
  id: string;
  title: string;
  startDate: string;
  completedDate?: string;
  status: GardenTrialStatus;
  expectedDurationValue?: number;
  expectedDurationUnit?: GardenTrialTimingUnit;
  expectedFinishDate?: string;
  timingReason?: string;
  purpose?: string;
  question?: string;
  expectation?: string;
  whatIsChanging?: string;
  whatShouldStayComparable?: string;
  watchingFor?: string;
  photoUrls?: string[];
  photoDates?: Array<string | undefined>;
  photoMetadata?: Array<
    SprigPhotoMetadata | undefined
  >;
  observations?: GardenTrialObservation[];
  result?: GardenTrialResult;
  conclusion?: string;
  nextTime?: string;
  lineageEventId?: string;
  comparisonGroups?: GardenTrialComparisonGroup[];
  relationships?: KnowledgeRelationship[];
  createdAt: string;
  updatedAt?: string;
}

export interface GalleryPhoto {
  id: string;
  photoUrl: string;
  photoDate?: string;
  title?: string;
  notes?: string;
  tags?: string[];
  relationships?: KnowledgeRelationship[];
  createdAt: string;
  updatedAt?: string;
}

export interface GardenImportSource {
  batchId: string;
  itemId: string;
}

export type GardenImportAction =
  | 'observation' | 'journal' | 'treatment' | 'investigation' | 'link' | 'attach';

export interface GardenImportItem {
  id: string;
  status: 'pending' | 'approved' | 'skipped';
  excerpt?: string;
  speaker?: 'gardener' | 'unlabelled';
  photo?: {
    fingerprint: string;
    fileName: string;
    previewUrl?: string;
    captureDate?: string;
    captureTime?: string;
    captureOffset?: string;
  };
  draft: {
    action: GardenImportAction;
    title: string;
    body: string;
    eventDate: string;
    photoDate: string;
    relationships: KnowledgeRelationship[];
    destination?: KnowledgeRelationship;
  };
  result?: KnowledgeRelationship;
}

export type GardenImportBatch = {
  id: string;
  title: string;
  createdAt: string;
  items: GardenImportItem[];
} & ({
  kind: 'conversation';
  transcript: string;
  fingerprint: string;
} | {
  kind: 'photos';
});

export type WeatherMetric = 'rainfallMm' | 'minTemperatureC' | 'maxTemperatureC' | 'avgTemperatureC' | 'soilMoisturePercent'
  | `${'indoorTemperature' | 'indoorHumidity' | 'outdoorHumidity' | 'pressure' | 'windSpeed' | 'windGust'}${'Avg' | 'Max' | 'Min'}`;
export type WeatherMeasurements = Partial<Record<WeatherMetric, number>>;

export interface WeatherCorrection {
  id: string;
  metric: WeatherMetric;
  value: number | null;
  reason: string;
  recordedAt: string;
}

export interface GardenWeatherReading {
  id: string;
  date: string;
  growingPlaceId?: string;
  sourceName: string;
  original: WeatherMeasurements;
  originalContext: { date: string; sourceName: string; growingPlaceId?: string };
  stationImport?: {
    format: 'holman';
    fileName: string;
    raw: WeatherMeasurements;
    units: { temperature: 'C' | 'F'; rainfall: 'mm' | 'in'; wind: 'km/h' | 'm/s' | 'mph' | 'kn'; pressure: 'hPa' | 'inHg' };
  };
  historicalEstimate?: { locationKey: string; locationLabel: string; capturedAt: string };
  corrections: WeatherCorrection[];
  notes?: string;
  photoUrls?: string[];
  photoMetadata?: Array<SprigPhotoMetadata | undefined>;
  createdAt: string;
  updatedAt: string;
}

export interface GardenWeatherLocation {
  label: string;
  countryCode?: string;
  latitude: number;
  longitude: number;
  autoLoad?: boolean;
}

export interface HistoricalWeatherDay {
  source: 'open-meteo';
  date: string;
  locationKey: string;
  locationLabel: string;
  capturedAt: string;
  minTemperatureC?: number;
  maxTemperatureC?: number;
  rainfallMm?: number;
}

export type SyncedGardenerNickname = { value: string; kind: 'legacy' | 'explicit' };

export interface GardenData {
  gardenerNickname?: SyncedGardenerNickname;
  gardenMapFeatures?: GardenMapFeature[];
  compost?: import('./types/compost').CompostRecords;
  sprigInsightHistory?: Record<string, {
    insight: import('./utils/sprigInsights').SprigInsight;
    status: 'acknowledged' | 'put-aside';
  }>;
  plantStories: PlantStory[];
  plantStoryLineageEvents?: PlantStoryLineageEvent[];
  growingSpaces: GrowingSpace[];
  growingPlaces: GrowingPlace[];
  growingSetups: GrowingSetup[];
  ingredients: Ingredient[];
  products: GardenProduct[];
  purchases: PurchaseRecord[];
  costAllocations: CostAllocation[];
  events: GardenEvent[];
  harvests: HarvestRecord[];
  plans: GardenPlan[];
  gardenNotes?: GardenNote[];
  plantReferences?: PlantReference[];
  savedKnowledgeSources?: SavedKnowledgeSource[];
  gardenTrials?: GardenTrial[];
  gardenInvestigations?: GardenInvestigation[];
  gardenImportBatches?: GardenImportBatch[];
  weatherReadings?: GardenWeatherReading[];
  bomWeatherUrl?: string;
  weatherLocation?: GardenWeatherLocation;
  galleryPhotos?: GalleryPhoto[];
  savedComparisons: SavedComparison[];
}
