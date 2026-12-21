import type { ReactNode } from 'react'
import sprigWave from '../../images/sprig/sprig-wave.png'
import poses from '../../images/sprig/sprig-moment-poses.webp'
import '../../css/sprig-moment.css'

type Mood = 'curious' | 'celebrate' | 'peek'
const poseBox: Record<Mood, string> = {
  curious: '0 95 510 840',
  celebrate: '513 95 505 840',
  peek: '1025 125 511 810',
}
const outline = {
  curious: 'M23 13 Q23 1 49 4 Q66 6 76 10 Q97 6 107 14 Q130 2 154 11 Q174 5 196 14 Q222 3 251 10 Q278 5 288 27 Q302 34 295 54 Q307 77 288 91 Q300 112 283 126 Q276 147 247 142 Q232 152 206 144 Q183 153 159 144 Q138 152 109 145 Q84 154 68 141 Q40 149 26 135 Q3 135 9 116 Q-1 100 10 83 Q0 63 11 48 Q3 31 23 13 Z',
  celebrate: 'M21 18 Q23 11 35 13 L80 11 L94 5 Q98 2 105 6 L119 12 L176 7 L196 12 L250 6 Q270 3 283 15 L287 32 L298 43 Q301 48 293 53 L287 58 L292 97 L299 110 Q301 118 291 121 L283 125 L276 141 Q271 147 257 145 L199 141 L176 147 Q166 151 158 144 L119 142 L75 146 L61 142 L23 145 Q12 145 12 134 L14 100 L4 91 Q0 86 7 81 L15 76 L10 33 Q11 22 21 18 Z',
} as const

export default function SprigMoment({ mood, line, action, children, onDismiss, potatoBasket = false }: {
  potatoBasket?: boolean
  mood: Mood
  line: string
  action?: { label: string; onClick: () => void }
  children?: ReactNode
  onDismiss: () => void
}) {
  return <aside className={'sprig-moment sprig-moment-' + mood} aria-label="Sprig says">
    {mood === 'celebrate' && !potatoBasket ? <img className="sprig-moment-pose" src={sprigWave} alt="" /> : <svg className="sprig-moment-pose" viewBox={poseBox[mood]} aria-hidden="true" focusable="false">
      <image href={poses} width="1536" height="1024" />
    </svg>}
    <div className="sprig-moment-bubble">
      {mood !== 'peek' && <svg className="sprig-moment-outline" viewBox="0 0 300 150" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d={outline[mood]} vectorEffect="non-scaling-stroke" />
      </svg>}
      <button type="button" className="sprig-moment-dismiss" aria-label="Put Sprig’s message aside" onClick={onDismiss}>×</button>
      <p className="sprig-moment-line">{line}</p>
      {action && <button type="button" className="secondary-button sprig-moment-action" onClick={action.onClick}>{action.label}</button>}
      {children}
    </div>
  </aside>
}
