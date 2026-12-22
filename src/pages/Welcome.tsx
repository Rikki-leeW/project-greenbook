import { useRef, useState } from 'react'
import GardenNicknameEditor from '../components/sprig/GardenNicknameEditor'
import welcomeBackground from '../images/backgrounds/welcome-garden-desktop.png'
import welcomeBackgroundMobile from '../images/backgrounds/welcome-garden-mobile.png'

interface WelcomeProps {
  onEnter: () => void
  onGuide: () => void
  gardenName?: string
  gardenerNickname?: string
  onSaveNickname?: (nickname: string) => boolean | Promise<boolean>
}

export default function Welcome({
  onEnter,
  onGuide,
  gardenName,
  gardenerNickname = '',
  onSaveNickname,
}: WelcomeProps) {
  const nicknameDialog = useRef<HTMLDialogElement>(null)
  const [dialogSession, setDialogSession] = useState(0)
  const trimmedGardenName = gardenName?.trim()
  const enterLabel = trimmedGardenName
    ? `Enter ${trimmedGardenName}`
    : 'Enter your garden'

  return (
    <main className="welcome-page">
      <picture className="welcome-backdrop" aria-hidden="true">
        <source media="(max-width: 620px)" srcSet={welcomeBackgroundMobile} />
        <img src={welcomeBackground} alt="" />
      </picture>

      <div className="welcome-scene">
        <picture className="welcome-artwork" aria-hidden="true">
          <source media="(max-width: 620px)" srcSet={welcomeBackgroundMobile} />
          <img src={welcomeBackground} alt="" />
        </picture>

        <section className="welcome-card" aria-labelledby="welcome-title">
          <div className="welcome-content">
            <p className="welcome-eyebrow">
              <span className="welcome-eyebrow-full">A personal botanical chronicle</span>
              <span className="welcome-eyebrow-short">Botanical chronicle</span>
            </p>

            <h1 id="welcome-title">
              Garden <span>of Mine</span>
            </h1>

            <div className="welcome-divider" aria-hidden="true">
              <span />
              <span className="welcome-divider-leaf">◆</span>
              <span />
            </div>

            {!gardenerNickname && onSaveNickname && <div className="welcome-nickname-invite">
              <p>Sprig would love to know what to call you.</p>
              <button type="button" className="garden-nickname-shortcut" aria-haspopup="dialog"
                onClick={() => nicknameDialog.current?.showModal()}>
                Enter your gardening nickname if you want to.
              </button>
            </div>}
            <p className="welcome-intro">
              {gardenerNickname ? <>Welcome, <bdi>{gardenerNickname}</bdi>.</> : 'Every garden tells a story.'}
              <br />
              <span className="welcome-intro-detail">
                <span>You grow the garden.</span>{' '}
                <span>Sprig keeps the story.</span>
              </span>
            </p>

            <button type="button" className="enter-button" onClick={onEnter}>
              {enterLabel}
            </button>
            <button type="button" className="secondary-button welcome-guide-button" onClick={onGuide}>
              Take a tour with Sprig
            </button>
          </div>
        </section>
      </div>
      {onSaveNickname && <>
        <dialog ref={nicknameDialog} className="garden-nickname-dialog" aria-labelledby="welcome-nickname-title"
          onClose={() => setDialogSession(session => session + 1)}>
          <h2 id="welcome-nickname-title">Your garden nickname</h2>
          <GardenNicknameEditor key={dialogSession} name={gardenerNickname} onSave={onSaveNickname}
            onFinish={() => nicknameDialog.current?.close()} />
        </dialog>
      </>}
    </main>
  )
}
