import { useRef } from 'react'
import GardenLayout from '../components/layout/GardenLayout'
import type { AppPage } from '../types/navigation'
import sprigPortrait from '../images/sprig/sprig-character-portrait-approved.png'
import sprigStanding from '../images/sprig/sprig-standing.png'
import sprigNoticing from '../images/sprig/sprig-noticing.png'
import '../css/pages/getting-started.css'

const steps = [
  {
    title: 'Hello, I’m Sprig',
    text: 'Start in Today. It’s where you can add a plant, write a journal entry, or record a harvest. I’ll also show you things I’ve noticed as your garden records grow.',
    image: sprigPortrait,
    page: 'gate',
    action: 'Open Today',
  },
  {
    title: 'When can I sow and harvest?',
    text: 'Use the Sowing & Harvest Calculator to see when you can sow a crop and roughly when it could be ready to harvest. You’ll find it in the Satchel under Sowing & Harvest Calculator, or on the Calendar & Planning page.',
    image: sprigStanding,
    page: 'calendar',
    action: 'Open Sowing & Harvest Calculator',
    anchor: 'sprig-sowing-harvest-calculator',
  },
  {
    title: 'Already have a growing garden? Wonderful!',
    text: 'You don’t need to remember when everything was planted or how it started. Begin with what you know today. Add photographs, observations and harvests as you go. Your garden’s story can grow with you.',
    image: sprigNoticing,
    page: 'journal',
    action: 'Open Garden Journal',
  },
  {
    title: 'Start a Plant Story',
    text: 'Pick one plant you’re growing. Open Plants and choose Add a plant. Give it a name and record when its story began. You can add photos and observations as it grows.',
    image: sprigStanding,
    page: 'plants',
    action: 'Open Plants',
  },
  {
    title: 'Record a garden moment',
    text: 'Open the Garden Journal and add an entry. A quick note about what you saw or did is enough. Link it to the Plant Stories involved so you can find that moment again.',
    image: sprigNoticing,
    page: 'journal',
    action: 'Open Garden Journal',
  },
  {
    title: 'Set up your local weather',
    text: 'In Garden Weather, search for your suburb or postcode and choose your Open-Meteo location. Turn on automatic weather if you want me to keep recent daily estimates. Your BOM link is set up separately.',
    image: sprigStanding,
    page: 'weather',
    action: 'Open Garden Weather',
  },
  {
    title: 'Keep what you’re learning',
    text: 'In the Satchel, Garden Knowledge is where you can keep ideas worth coming back to. Use Garden Notes for observations and questions, and Saved Tips & Sources for useful advice and where you found it.',
    image: sprigStanding,
    page: 'garden-notes',
    action: 'Open Garden Notes',
  },
  {
    title: 'Look back with Garden Knowledge',
    text: 'The Garden Almanac brings together your records so you can look back across seasons. Plant Reference is a handy place to look up plant information as you plan what to grow.',
    image: sprigNoticing,
    page: 'garden-almanac',
    action: 'Open Garden Almanac',
  },
  {
    title: 'Your garden is what guides me',
    text: 'Garden of Mine builds a picture of your garden from what you record. When you save plant stories, journal entries, weather readings and harvests, I can connect them to spot patterns, show the records behind a suggestion, and help you decide what to watch next.',
    image: sprigPortrait,
    page: 'sprig-smart',
    action: 'See what Sprig has noticed',
  },
  {
    title: 'Ask me about your garden',
    text: 'Try My Garden Records in Ask Sprig once you’ve recorded a few moments. You could ask, “What should I pay attention to this week?” You can find this tour again in the Satchel.',
    followUp: 'However, for everyday questions you’d usually search online, choose AI Gardening Help and Photos. Chat right here in GOM about identifying a plant, spotting pests or diseases, or finding out what a particular plant needs. You can add a photo if it helps.',
    image: sprigPortrait,
    page: 'ask-sprig',
    action: 'Open Ask Sprig',
  },
] as const

interface Props {
  stepIndex: number
  onStepChange: (index: number) => void
  onNavigate: (page: AppPage) => void
}

export default function GettingStarted({ stepIndex, onStepChange, onNavigate }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const step = steps[stepIndex]
  const isLastStep = stepIndex === steps.length - 1

  function changeStep(index: number) {
    onStepChange(index)
    heading.current?.focus()
  }

  return (
    <GardenLayout activePage="how-to-use" onNavigate={onNavigate}>
      <main className="garden-page garden-category-page garden-guide">
        <h1>How to use Garden of Mine</h1>
        <section className="garden-guide-card" aria-labelledby="garden-guide-step">
          <img className="garden-guide-sprig" src={step.image} alt="" />
          <div className="garden-guide-copy">
            <h2 id="garden-guide-step" tabIndex={-1} ref={heading} aria-live="polite">{step.title}</h2>
            <p>{step.text}</p>
            {'followUp' in step && <p>{step.followUp}</p>}
            <button type="button" className="secondary-button" onClick={() => {
              if ('anchor' in step) window.location.hash = step.anchor
              onNavigate(step.page)
            }}>
              {step.action}
            </button>
          </div>
        </section>
        <nav className="garden-guide-actions" aria-label="Tour steps">
          <button type="button" className="secondary-button" disabled={stepIndex === 0} onClick={() => changeStep(stepIndex - 1)}>Back</button>
          <span aria-live="polite">Step {stepIndex + 1} of {steps.length}</span>
          <button type="button" className="primary-button" onClick={() => {
            if (isLastStep) onNavigate('gate')
            else changeStep(stepIndex + 1)
          }}>{isLastStep ? 'Finish tour' : 'Next'}</button>
        </nav>
      </main>
    </GardenLayout>
  )
}
