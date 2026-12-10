import { useEffect, useRef, useState } from 'react'
import GardenLayout from '../components/layout/GardenLayout'
import type { AppPage } from '../types/navigation'
import '../css/pages/getting-started.css'

interface Props {
  onNavigate: (page: AppPage) => void
}

export default function GettingStarted({ onNavigate }: Props) {
  const observer = useRef<ResizeObserver | null>(null)
  const [height, setHeight] = useState(760)
  const tourUrl = `${import.meta.env.BASE_URL}Garden-tour-Sprig.html`

  useEffect(() => () => observer.current?.disconnect(), [])

  return (
    <GardenLayout activePage="how-to-use" onNavigate={onNavigate}>
      <main className="garden-page garden-category-page garden-guide">
        <h1>How to use Garden of Mine</h1>
        <iframe
          className="garden-guide-frame"
          title="Sprig’s animated tour"
          src={tourUrl}
          style={{ height }}
          onLoad={event => {
            observer.current?.disconnect()
            const body = event.currentTarget.contentDocument?.body
            if (!body) return
            const resize = () => setHeight(Math.ceil(body.getBoundingClientRect().height))
            observer.current = new ResizeObserver(resize)
            observer.current.observe(body)
            resize()
          }}
        />
      </main>
    </GardenLayout>
  )
}
