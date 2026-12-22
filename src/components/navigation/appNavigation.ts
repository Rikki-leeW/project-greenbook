import type {
  AppPage,
} from '../../types/navigation'


export type SprigPageStatus =
  | 'live'
  | 'coming-later'


export type SprigLibraryView =
  | 'home'
  | 'growing-recipes'
  | 'ingredients'
  | 'products'


export const gardenMapHash = '#sprig-garden-map'

export type SprigCalendarView =
  | 'sowing-guide'
  | 'planting-soil-care'
  | 'calculator'


export interface SprigNavigationItem {
  id: string

  label: string

  icon: string

  status: SprigPageStatus

  page?: AppPage

  /*
   * Optional destination inside a major
   * Sprig page.
   *
   * Garden Library uses this when Sprig
   * needs to open a particular shelf
   * directly.
   */
  libraryView?: SprigLibraryView

  /*
   * Optional doorway into a particular part
   * of Calendar.
   *
   * Calendar remains the real destination.
   */
  calendarView?: SprigCalendarView
  openMap?: boolean

  note?: string
}


export interface SprigNavigationSection {
  id: string

  title: string

  items: SprigNavigationItem[]
}


/**
 * ========================================
 * SPRIG APPLICATION MAP
 * ========================================
 *
 * This is the central map of Sprig.
 *
 * The Satchel reads from this file rather
 * than maintaining its own independent
 * navigation list.
 *
 * Important architectural rule:
 *
 * Growing is one gardener-facing
 * destination.
 *
 * Within Growing:
 *
 * WHERE IT GROWS
 *   Growing Places
 *
 * WHAT IT GROWS IN
 *   My Recipes
 *   Bought Mixes
 *   Growing Systems
 *   Ground Types
 *
 * Ingredients and Products remain reusable
 * Library records rather than becoming
 * top-level garden destinations.
 *
 * The internal AppPage route for Growing
 * currently remains "growing-places" for
 * backwards compatibility. The gardener
 * does not need to know or care what the
 * internal route is called.
 */
export const sprigNavigation:
  SprigNavigationSection[] = [

    {
      id: 'search',
      title: 'Search',
      items: [
        {
        id: 'search-sprig',
        label: 'Search Garden of Mine',
        icon: '🔎',
        status: 'live',
        page: 'search',
        note: 'Find anything Sprig remembers across your garden stories, records and plans',
      }],
    },


    {
      id: 'start-here',
      title: 'Start here',
      items: [
        { id: 'garden-map', label: 'Map', icon: '🗺️', status: 'live', page: 'growing-places', openMap: true, note: 'Lay out beds, orchards and patches, and add several plants or a whole block at once' },
        { id: 'today-in-the-garden', label: 'Garden Gate', icon: '🌿', status: 'live', page: 'gate', note: 'Your garden overview and quick actions' },
        { id: 'help', label: 'How to use Garden of Mine', icon: '🌿', status: 'live', page: 'how-to-use', note: 'Take a first tour with Sprig' },
      ],
    },

    {
      id:
        'garden-of-mine',

      title:
        'Plants and growing spaces',

      items: [
        {
          id:
            'plants',

          label:
            'Plants',

          icon:
            '🌱',

          status:
            'live',

          page:
            'plants',
        },

        {
          id:
            'growing',

          label:
            'Growing Places & Setups',

          icon:
            '🪴',

          status:
            'live',

          page:
            'growing-places',

          note:
            'Manage beds, pots and growing setups',
        },

        {
          id:
            'comparisons',

          label:
            'Comparisons',

          icon:
            '📊',

          status:
            'live',

          page:
            'comparisons',

          note:
            'Saved side-by-side views of your garden stories',
        },

        {
          id:
            'garden-library',

          label:
            'Garden Library',

          icon:
            '📚',

          status:
            'live',

          page:
            'library',

          libraryView:
            'home',

          note:
            'Reusable ingredients, products and other garden reference records',
        },
      ],
    },


    {
      id:
        'garden-record',

      title:
        'Garden records',

      items: [
        { id: 'compost', label: 'Compost', icon: '🍂', status: 'live', page: 'compost' },
        {
          id:
            'garden-journal',

          label:
            'Garden Journal',

          icon:
            '📖',

          status:
            'live',

          page:
            'journal',
        },

        {
          id:
            'harvests',

          label:
            'Harvests',

          icon:
            '🧺',

          status:
            'live',

          page:
            'harvest',
        },

        {
          id:
            'garden-trials',

          label:
            'Garden Trials',

          icon:
            '🧪',

          status:
            'live',

          page:
            'garden-trials',

          note:
            'Questions, evidence and experiments gathered from the real garden',
        },

        {
          id: 'weather',
          label: 'Garden Weather',
          icon: '🌦️',
          status: 'live',
          page: 'weather',
          note: 'Record weather and local growing conditions',
        },

      ],
    },

    {
      id: 'planning-tools',
      title: 'Planning tools',
      items: [
        {
          id:
            'calendar-planning',

          label:
            'Calendar & Planning',

          icon:
            '📅',

          status:
            'live',

          page:
            'calendar',

          note:
            'Your garden through time: what happened, what is expected and what you are planning',
        },

        {
          id: 'when-to-sow',
          label: 'When to Sow',
          icon: '🌱',
          status: 'live',
          page: 'calendar',
          calendarView: 'sowing-guide',
          note: 'Browse the plant encyclopedia and plan a sowing',
        },

        {
          id: 'planting-soil-care',
          label: 'Planting & Soil Care',
          icon: '🌿',
          status: 'live',
          page: 'calendar',
          calendarView: 'planting-soil-care',
          note: 'Companions, succession planting, pests and healthy soil',
        },
        {
          id:
            'sowing-harvest-calculator',

          label:
            'Sowing & Harvest Calculator',

          icon:
            '🧮',

          status:
            'live',

          page:
            'calendar',

          calendarView:
            'calculator',

          note:
            'Do the garden maths: work forwards or backwards from sowing, planting and harvest dates',
        },
      ],
    },


    {
      id: 'sprig',
      title: 'Sprig',
      items: [
        {
          id: 'ask-sprig',
          label: 'Ask Sprig',
          icon: '🌿',
          status: 'live',
          page: 'ask-sprig',
          note: 'Look back through your garden or ask for help with plants, pests and disease',
        },
        {
          id: 'sprig-smart',
          label: 'What Sprig Has Noticed',
          icon: '🌱',
          status: 'live',
          page: 'sprig-smart',
          note: 'Patterns, comparisons and useful things Sprig is beginning to notice from your own garden records',
        },
        {
          id: 'investigations',
          label: 'Sprig Investigations',
          icon: '🔎',
          status: 'live',
          page: 'investigations',
          note: 'Gather evidence and follow a garden question over time',
        },
        {
          id: 'garden-imports',
          label: 'Garden Imports',
          icon: '📥',
          status: 'live',
          page: 'garden-imports',
          note: 'Review pasted conversations and phone photos before saving them to your garden',
        },
      ],
    },


    {
      id:
        'garden-knowledge',

      title:
        'Garden Knowledge',

      items: [
        {
          id:
            'garden-notes',

          label:
            'Garden Notes',

          icon:
            '📝',

          status:
            'live',

          page:
            'garden-notes',

          note:
            'Capture thoughts, questions, observations and old notes without forcing them into garden history',
        },

        {
          id:
            'garden-almanac',

          label:
            'Garden Almanac',

          icon:
            '📖',

          status:
            'live',

          page:
            'garden-almanac',

          note:
            'What your own garden is beginning to teach you, gathered from real records and saved knowledge',
        },

        {
          id:
            'plant-reference',

          label:
            'Plant Reference',

          icon:
            '🌿',

          status:
            'live',

          page:
            'plant-reference',

          note:
            'Reusable knowledge about crops and varieties, kept separate from individual Plant Stories',
        },

        {
          id:
            'saved-tips',

          label:
            'Saved Tips & Sources',

          icon:
            '🔖',

          status:
            'live',

          page:
            'saved-sources',

          note:
            'Advice, links, screenshots and useful finds with their provenance kept attached',
        },
      ],
    },


    {
      id:
        'photographs',

      title:
        'Photographs',

      items: [
        {
          id:
            'garden-gallery',

          label:
            'Garden Gallery',

          icon:
            '📷',

          status:
            'live',

          page:
            'garden-gallery',

          note:
            'One visual doorway into photographs remembered throughout Sprig',
        },
      ],
    },


    {
      id:
        'garden-stores',

      title:
        'Garden Stores',

      items: [
        {
          id:
            'suppliers',

          label:
            'Suppliers',

          icon:
            '🏡',

          status:
            'coming-later',
        },

        {
          id:
            'costs-allocations',

          label:
            'Costs & Allocations',

          icon:
            '💰',

          status:
            'coming-later',
        },
      ],
    },


    {
      id:
        'history',

      title:
        'History',

      items: [

        {
          id:
            'archives',

          label:
            'Archives',

          icon:
            '🗄️',

          status:
            'live',

          page:
            'archives',

          note:
            'Find and restore archived Plant Stories, growing recipes, ingredients and products',
        },
      ],
    },


    {
      id: 'settings-safety',
      title: 'Settings and Safety',
      items: [
        { id: 'backup-restore', label: 'Backup & Restore', icon: '💾', status: 'live', page: 'backup', note: 'Keep a safe portable copy of your whole Sprig garden' },
        { id: 'garden-nickname', label: 'Your garden nickname', icon: '🌱', status: 'live', page: 'garden-nickname', note: 'Choose what Sprig calls you across your linked garden' },
        { id: 'settings', label: 'Settings', icon: '⚙️', status: 'coming-later' },
      ],
    },



  ]
