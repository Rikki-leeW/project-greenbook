import { useCallback, useEffect, useRef, useState } from 'react'
import GardenLayout from '../components/layout/GardenLayout'
import type { AppPage } from '../types/navigation'
import '../css/pages/getting-started.css'

const tourRoutes: Partial<Record<AppPage, readonly string[]>> = {
  gate: [''], calendar: ['', '#sprig-when-to-sow', '#sprig-sowing-harvest-calculator'],
  'growing-places': ['#sprig-garden-map'], plants: [''], journal: [''], weather: [''],
  'garden-notes': [''], 'garden-almanac': [''], 'sprig-smart': [''], 'ask-sprig': [''],
  compost: [''], backup: [''],
}

interface Props {
  onNavigate: (page: AppPage) => void
}

export default function GettingStarted({ onNavigate }: Props) {
  const tourFrame = useRef<HTMLIFrameElement | null>(null)
  const videosFrame = useRef<HTMLIFrameElement | null>(null)
  const viewControls = useRef<HTMLDivElement | null>(null)
  const [view, setView] = useState<'tour' | 'videos'>('tour')
  const [helpNotice, setHelpNotice] = useState('')
  const [tourHeight, setTourHeight] = useState(760)
  const [videosHeight, setVideosHeight] = useState(800)
  const tourUrl = `${import.meta.env.BASE_URL}Garden-tour-Sprig.html?edition=4`
  const videosUrl = `${import.meta.env.BASE_URL}Garden-help-videos.html`

  const showVideos = useCallback(() => {
    if (!navigator.onLine) { setHelpNotice('The short videos need an internet connection. You can keep using the animated tour.'); return }
    setHelpNotice('')
    setView('videos')
  }, [])

  useEffect(() => {
    if (view === 'videos') tourFrame.current?.contentWindow?.postMessage({ type: 'gom-help-pause' }, window.location.origin)
  }, [view])

  useEffect(() => {
    function openTourPage(event: MessageEvent) {
      if (event.origin !== window.location.origin || !event.source) return
      const fromTour = event.source === tourFrame.current?.contentWindow
      const fromVideos = event.source === videosFrame.current?.contentWindow
      if (!fromTour && !fromVideos) return
      if (event.data?.type === 'gom-tour-height') {
        const nextHeight = event.data.height
        if (Number.isInteger(nextHeight) && nextHeight > 0 && nextHeight < 20000) {
          if (fromTour) setTourHeight(nextHeight)
          else setVideosHeight(nextHeight)
        }
        return
      }
      if (event.data?.type === 'gom-help-show') {
        if (fromTour && event.data.view === 'videos') showVideos()
        else if (fromVideos && event.data.view === 'tour') setView('tour')
        else return
        viewControls.current?.scrollIntoView({ block: 'start' })
        return
      }
      if (event.data?.type !== 'gom-tour-navigate') return
      const { page, anchor } = event.data as { page?: unknown; anchor?: unknown }
      if (typeof page !== 'string' || typeof anchor !== 'string' || !Object.hasOwn(tourRoutes, page) ||
        !tourRoutes[page as AppPage]?.includes(anchor)) return
      window.location.hash = anchor
      onNavigate(page as AppPage)
    }
    window.addEventListener('message', openTourPage)
    return () => window.removeEventListener('message', openTourPage)
  }, [onNavigate, showVideos])

  return (
    <GardenLayout activePage="how-to-use" onNavigate={onNavigate}>
      <main className="garden-page garden-category-page garden-guide">
        <h1>How to use Garden of Mine</h1>
        <details>
          <summary>Privacy and visit counts</summary>
          <p>The published web app uses Cloudflare Web Analytics to count ordinary opens and visits from our homepage in aggregate. It does not measure what you view inside the app or send your garden records, photos, chats or access links. <a href="https://gardenofmine.app/#privacy" target="_blank" rel="noopener noreferrer">Read the Garden of Mine privacy notice</a>.</p>
        </details>
        <div ref={viewControls} className="garden-help-switch" role="group" aria-label="Choose how to learn Garden of Mine">
          <button type="button" aria-pressed={view === 'tour'} onClick={() => setView('tour')}>Animated tour with Sprig</button>
          <button type="button" aria-pressed={view === 'videos'} onClick={showVideos}>Watch short how-to videos (15)</button>
        </div>
        {helpNotice && <p className="garden-help-notice" role="status">{helpNotice}</p>}
        <iframe
          ref={tourFrame}
          hidden={view !== 'tour'}
          className="garden-guide-frame"
          title="Sprig’s animated tour"
          src={tourUrl}
          style={{ height: tourHeight }}
          onLoad={event => {
            const height = event.currentTarget.contentDocument?.body.getBoundingClientRect().height
            if (height) setTourHeight(Math.ceil(height))
          }}
        />
        {view === 'videos' && <iframe
          ref={videosFrame}
          className="garden-guide-frame"
          title="Short how-to videos"
          src={videosUrl}
          allowFullScreen
          style={{ height: videosHeight }}
          onLoad={event => {
            const height = event.currentTarget.contentDocument?.body.getBoundingClientRect().height
            if (height) setVideosHeight(Math.ceil(height))
          }}
        />}
      </main>
    </GardenLayout>
  )
}
