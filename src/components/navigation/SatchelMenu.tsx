import type {
  AppPage,
} from '../../types/navigation'

import {
  gardenMapHash,
  sprigNavigation,
} from './appNavigation'
import { useModalDialog } from '../../hooks/useModalDialog'


type LibraryDestination =
  | 'library'
  | 'growing-recipes'
  | 'ingredients'
  | 'products'


interface SatchelMenuProps {
  isOpen: boolean

  onClose: () => void

  onNavigate: (
    page: AppPage,
    libraryView?: LibraryDestination,
  ) => void
}


export default function SatchelMenu({
  isOpen,
  onClose,
  onNavigate,
}: SatchelMenuProps) {
  const dialogRef = useModalDialog<HTMLElement>(onClose, isOpen)

  if (!isOpen) {
    return null
  }


  /* =======================================
     NAVIGATION
  ======================================= */

  function handleNavigate(
    page: AppPage,
    libraryView?: LibraryDestination,
  ) {
    onClose()

    onNavigate(
      page,
      libraryView,
    )
  }

  const searchItem =
    sprigNavigation
      .find(section => section.id === 'search')
      ?.items[0]


  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Garden of Mine Satchel"
      onClick={
        onClose
      }
      style={{
        position:
          'fixed',

        inset:
          0,

        zIndex:
          5000,

        background:
          'rgba(25, 35, 27, 0.20)',

        padding:
          '0 12px 12px',

        display:
          'flex',

        justifyContent:
          'flex-end',

        alignItems:
          'flex-start',
      }}
    >
      <section
        className="garden-satchel-panel"
        ref={dialogRef}
        role="document"
        tabIndex={-1}
        onClick={(
          event,
        ) =>
          event.stopPropagation()
        }
      >

        {/* =======================================
            SATCHEL HEADER
        ======================================= */}

        <div className="garden-satchel-heading">
          <div>
            <p
              style={{
                margin:
                  '0 0 4px',

                fontSize:
                  '0.75rem',

                fontWeight:
                  800,

                letterSpacing:
                  '0.1em',

                textTransform:
                  'uppercase',

              }}
            >
              Garden of Mine
            </p>


            <h2
              style={{ margin: 0 }}
            >
              Satchel
            </h2>


            <p
              style={{
                margin:
                  '6px 0 0',

              }}
            >
              Everything in the garden,
              tucked in here.
            </p>
          </div>


          <button
            className="garden-satchel-close"
            type="button"
            onClick={
              onClose
            }
            aria-label="Close Satchel"
          >
            ×
          </button>
        </div>

        {searchItem?.page && (
          <button
            className="garden-satchel-search"
            data-dialog-initial-focus
            type="button"
            onClick={() => handleNavigate(searchItem.page!)}
            aria-label="Search Garden of Mine"
          >
            <span aria-hidden="true">🔎</span>
            <span>Search Garden of Mine…</span>
          </button>
        )}


        {/* =======================================
            DYNAMIC APP MAP
        ======================================= */}

        <div
          style={{
            display:
              'grid',

            gap:
              '22px',
          }}
        >
          {sprigNavigation
            .filter(section => section.id !== 'search')
            .map(
            (
              section,
            ) => (
              <section
                key={
                  section.id
                }
              >
                <h3
                  style={{
                    margin:
                      '0 0 8px',

                    fontSize:
                      '0.82rem',

                    textTransform:
                      'uppercase',

                    letterSpacing:
                      '0.09em',

                    color:
                      '#667263',
                  }}
                >
                  {
                    section.title
                  }
                </h3>


                <div>
                  {section.items.map(
                    (
                      item,
                    ) => {
                      const isAvailable =
                        item.status ===
                          'live' &&
                        Boolean(
                          item.page,
                        )


                      return (
                        <button
                          className="garden-satchel-item"
                          key={
                            item.id
                          }
                          type="button"
                          disabled={
                            !isAvailable
                          }
                          onClick={() => {
                            if (
                              !isAvailable ||
                              !item.page
                            ) {
                              return
                            }


                            /* =======================================
                               LIBRARY DESTINATION
                            ======================================= */

                            if (
                              item.page ===
                                'library' &&
                              item.libraryView
                            ) {
                              const libraryView:
                                LibraryDestination =
                                item.libraryView ===
                                  'home'
                                  ? 'library'
                                  : item.libraryView


                              handleNavigate(
                                'library',
                                libraryView,
                              )

                              return
                            }


                            /* =======================================
                               CALENDAR DESTINATIONS
                            ======================================= */

                            if (item.openMap) {
                              window.location.hash = gardenMapHash
                              handleNavigate('growing-places')
                              return
                            }

                            if (
                              item.page ===
                                'calendar'
                            ) {
                              if (item.calendarView === 'sowing-guide' || item.calendarView === 'planting-soil-care') {
                                window.location.hash = item.calendarView === 'sowing-guide' ? 'sprig-when-to-sow' : 'sprig-planting-soil-care'
                                handleNavigate('calendar')
                                return
                              }
                              if (
                                item.calendarView ===
                                  'calculator'
                              ) {
                                window.location.hash =
                                  'sprig-sowing-harvest-calculator'


                                handleNavigate(
                                  'calendar',
                                )

                                return
                              }


                              /*
                               * Ordinary Calendar & Planning always
                               * means the top of Calendar, even when
                               * the gardener is already somewhere
                               * further down the Calendar page.
                               */

                              window.location.hash = 'sprig-calendar-home'


                              handleNavigate(
                                'calendar',
                              )


                              window.requestAnimationFrame(
                                () => {
                                  window.requestAnimationFrame(
                                    () => {
                                      const calendarTop =
                                        document.getElementById(
                                          'sprig-calendar-top',
                                        )


                                      if (
                                        calendarTop
                                      ) {
                                        calendarTop.scrollIntoView({
                                          behavior:
                                            'smooth',

                                          block:
                                            'start',
                                        })
                                      } else {
                                        window.scrollTo({
                                          top:
                                            0,

                                          behavior:
                                            'smooth',
                                        })
                                      }
                                    },
                                  )
                                },
                              )


                              return
                            }


                            /* =======================================
                               STANDARD APP DESTINATION
                            ======================================= */

                            handleNavigate(
                              item.page,
                            )
                          }}
                          style={{
                            cursor:
                              isAvailable
                                ? 'pointer'
                                : 'default',

                            opacity:
                              isAvailable
                                ? 1
                                : 0.68,
                          }}
                        >
                          <span
                            style={{
                              width:
                                '28px',

                              flexShrink:
                                0,

                              fontSize:
                                '1.1rem',

                              textAlign:
                                'center',
                            }}
                          >
                            {
                              item.icon
                            }
                          </span>


                          <span
                            style={{
                              flex:
                                1,
                            }}
                          >
                            <span
                              style={{
                                display:
                                  'flex',

                                flexWrap:
                                  'wrap',

                                gap:
                                  '7px',

                                alignItems:
                                  'center',

                                fontWeight:
                                  700,
                              }}
                            >
                              {
                                item.label
                              }


                              {item.status ===
                                'coming-later' && (
                                <small
                                  style={{
                                    fontWeight:
                                      600,

                                    color:
                                      '#858b82',
                                  }}
                                >
                                  Coming later
                                </small>
                              )}
                            </span>


                            {item.note && (
                              <small
                                style={{
                                  display:
                                    'block',

                                  marginTop:
                                    '3px',

                                  lineHeight:
                                    1.35,

                                  color:
                                    '#56614f',
                                }}
                              >
                                {
                                  item.note
                                }
                              </small>
                            )}
                          </span>
                        </button>
                      )
                    },
                  )}
                </div>
              </section>
            ),
          )}
        </div>

      </section>
    </div>
  )
}
