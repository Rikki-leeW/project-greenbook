import { useContext } from 'react'
import { GardenNicknameContext } from '../sprig/gardenNicknameContext'
import type {
  AppPage,
} from '../../types/navigation'

import {
  sprigNavigation,
} from './appNavigation'
import { openSprigNavigationItem, type LibraryDestination } from './openSprigNavigationItem'
import { recordTodayPinUse } from './todayShortcuts'
import { useModalDialog } from '../../hooks/useModalDialog'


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
  const nickname = useContext(GardenNicknameContext).replace(/[\s’'.,!?;:…]+$/u, '').trim()
  const dashboard = sprigNavigation.flatMap(section => section.items).find(item => item.page === 'gate')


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
      aria-labelledby="garden-satchel-title"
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


            <h2 id="garden-satchel-title" style={{ margin: 0 }}>
              {nickname ? <><bdi>{nickname}{/s$/i.test(nickname) ? '’' : '’s'}</bdi> Satchel</> : 'Satchel'}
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

        {dashboard && <button
          className="garden-satchel-item garden-satchel-dashboard"
          data-dialog-initial-focus
          type="button"
          onClick={() => openSprigNavigationItem(dashboard, handleNavigate)}
        ><span aria-hidden="true">{dashboard.icon}</span> Garden Gate</button>}

        {searchItem?.page && (
          <button
            className="garden-satchel-search"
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
                  {section.items.filter(item => item.page !== 'gate').map(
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
                            if (isAvailable) {
                              recordTodayPinUse(item.id)
                              openSprigNavigationItem(item, handleNavigate)
                            }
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
