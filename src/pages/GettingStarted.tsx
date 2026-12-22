import { useEffect, useRef, useState } from 'react'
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
  const frame = useRef<HTMLIFrameElement | null>(null)
  const [height, setHeight] = useState(760)
  const tourUrl = `${import.meta.env.BASE_URL}Garden-tour-Sprig.html?edition=2`

  useEffect(() => {
    function openTourPage(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'gom-tour-height') {
        const nextHeight = event.data.height
        if (Number.isInteger(nextHeight) && nextHeight > 0 && nextHeight < 20000) setHeight(nextHeight)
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
  }, [onNavigate])

  return (
    <GardenLayout activePage="how-to-use" onNavigate={onNavigate}>
      <main className="garden-page garden-category-page garden-guide">
        <h1>How to use Garden of Mine</h1>
        <details>
          <summary>Privacy and visit counts</summary>
          <p>The published web app uses Cloudflare Web Analytics to count ordinary opens and visits from our homepage in aggregate. It does not measure what you view inside the app or send your garden records, photos, chats or access links. <a href="https://gardenofmine.app/#privacy" target="_blank" rel="noopener noreferrer">Read the Garden of Mine privacy notice</a>.</p>
        </details>
        <iframe
          ref={frame}
          className="garden-guide-frame"
          title="Sprig’s animated tour"
          src={tourUrl}
          style={{ height }}
          onLoad={event => {
            const body = event.currentTarget.contentDocument?.body
            if (body) setHeight(Math.ceil(body.getBoundingClientRect().height))
          }}
        />
      </main>
    </GardenLayout>
  )
}
