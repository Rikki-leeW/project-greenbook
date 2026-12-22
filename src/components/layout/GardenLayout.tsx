import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'

import type {
  AppPage,
} from '../../types/navigation'

import BottomNavigation from '../navigation/BottomNavigation'
import { gardenMapHash } from '../navigation/appNavigation'

import SatchelMenu from '../navigation/SatchelMenu'


const OpenSatchel = createContext<(() => void) | null>(null)

export function GardenSatchelTrigger({ children, className }: { children: ReactNode; className?: string }) {
  const open = useContext(OpenSatchel)
  return open ? <button type="button" className={className} onClick={open} aria-haspopup="dialog">{children}</button> : null
}


type LibraryDestination =
  | 'library'
  | 'growing-recipes'
  | 'ingredients'
  | 'products'


interface GardenLayoutProps {
  children: ReactNode

  activePage: AppPage
  gardenMapActive?: boolean

  onNavigate: (
    page: AppPage,
    libraryView?: LibraryDestination,
  ) => void
}


export default function GardenLayout({
  children,
  activePage,
  gardenMapActive = false,
  onNavigate,
}: GardenLayoutProps) {

  const [
    isSatchelOpen,
    setIsSatchelOpen,
  ] =
    useState(false)

  useEffect(() => {
    const heading = document.querySelector<HTMLElement>(
      '.garden-layout-content h1',
    )

    if (!heading) {
      return
    }

    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
  }, [activePage])


  function handleNavigate(
    page: AppPage,
    libraryView?: LibraryDestination,
  ) {
    setIsSatchelOpen(
      false,
    )

    onNavigate(
      page,
      libraryView,
    )
  }


  return (
    <>

      <a className="garden-skip-link" href="#garden-main-content">
        Skip to page content
      </a>

      {/* =======================================
          TOP SATCHEL BUTTON
      ======================================= */}

      <button
        type="button"
        onClick={() =>
          setIsSatchelOpen(
            true,
          )
        }
        aria-label="Open Sprig Satchel"
        className={activePage === 'gate' ? 'garden-satchel-toggle garden-satchel-toggle-dashboard' : 'garden-satchel-toggle'}
      >
        ☰ Satchel
      </button>


      {/* =======================================
          PAGE
      ======================================= */}

      <div
        id="garden-main-content"
        className="garden-layout-content"
        tabIndex={-1}
      >
        <OpenSatchel.Provider value={() => setIsSatchelOpen(true)}>
          {children}
        </OpenSatchel.Provider>
      </div>


      {/* =======================================
          SIMPLE BOTTOM NAVIGATION
      ======================================= */}

      <BottomNavigation
        gardenMapActive={gardenMapActive}
        onOpenMap={() => {
          window.location.hash = gardenMapHash
          handleNavigate('growing-places')
        }}
        activePage={
          activePage
        }

        onNavigate={
          handleNavigate
        }

        onOpenSatchel={() =>
          setIsSatchelOpen(
            true,
          )
        }
      />


      {/* =======================================
          SATCHEL
      ======================================= */}

      <SatchelMenu
        isOpen={
          isSatchelOpen
        }

        onClose={() =>
          setIsSatchelOpen(
            false,
          )
        }

        onNavigate={
          handleNavigate
        }
      />

    </>
  )
}
