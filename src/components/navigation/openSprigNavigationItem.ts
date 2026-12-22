import type { AppPage } from '../../types/navigation'
import { gardenMapHash, type SprigNavigationItem } from './appNavigation'

export type LibraryDestination = 'library' | 'growing-recipes' | 'ingredients' | 'products'
export type NavigateSprig = (page: AppPage, libraryView?: LibraryDestination) => void

/** Keep Satchel and Today favourites at the same real app destinations. */
export function openSprigNavigationItem(item: SprigNavigationItem, navigate: NavigateSprig) {
  if (item.status !== 'live' || !item.page) return
  if (item.page === 'library' && item.libraryView) {
    navigate('library', item.libraryView === 'home' ? 'library' : item.libraryView)
    return
  }
  if (item.openMap) {
    window.location.hash = gardenMapHash
    navigate('growing-places')
    return
  }
  if (item.page === 'calendar') {
    const viewHash = item.calendarView === 'sowing-guide' ? 'sprig-when-to-sow'
      : item.calendarView === 'planting-soil-care' ? 'sprig-planting-soil-care'
        : item.calendarView === 'calculator' ? 'sprig-sowing-harvest-calculator' : 'sprig-calendar-home'
    window.location.hash = viewHash
    navigate('calendar')
    if (!item.calendarView) {
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        const top = document.getElementById('sprig-calendar-top')
        if (top) top.scrollIntoView({ behavior: 'smooth', block: 'start' })
        else window.scrollTo({ top: 0, behavior: 'smooth' })
      }))
    }
    return
  }
  navigate(item.page)
}
