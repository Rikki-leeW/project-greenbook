import { useEffect, useRef } from 'react'
import type { SprigChatTurn } from '../../services/sprigChats'

function ChatReply({ turn, isFollowUp }: { turn: SprigChatTurn; isFollowUp: boolean }) {
  const { advice, guides, status } = turn
  if (status === 'working') return null
  return <div className="ask-sprig-message ask-sprig-message--reply">
    <p className="ask-sprig-speaker">{advice ? `Sprig · ${turn.aiSource === 'private' ? 'Google Gemini' : 'On-device AI'}` : 'Sprig'}</p>
    {advice && <>
      <p className="ask-sprig-advice">{advice.answer}</p>
      {advice.checks.length > 0 && <ul>{advice.checks.map(check => <li key={check}>{check}</li>)}</ul>}
      {advice.followUp && <div className="ask-sprig-follow-up"><strong>Sprig asks</strong><p>{advice.followUp}</p></div>}
    </>}
    {status === 'failed' && <p>Sprig couldn’t finish this reply.</p>}
    {status === 'stopped' && <p>Reply stopped.</p>}
    {status === 'guides' && !guides.length && <p>{isFollowUp
      ? 'No starter guide matched this follow-up. Sprig can’t respond to new details without AI. You can revisit any earlier guides above or use a Sprig trial link for conversational replies.'
      : 'The starter guides cover watering, pests and plant health. Name the plant and describe what you’ve noticed.'}</p>}
    {guides.length > 0 && status !== 'stopped' && <details open={status === 'guides' ? true : undefined}>
      <summary>Starter guides</summary>
      {guides.map(guide => <div key={guide.title}>
        <p><strong>{guide.title}</strong></p>
        {!advice && <p>{guide.answer}</p>}
        <ul>{guide.links.map(link => <li key={link.url}>
          <a href={link.url} target="_blank" rel="noreferrer">{link.label}</a>
        </li>)}</ul>
      </div>)}
    </details>}
  </div>
}

export default function SprigChatTranscript({ turns, live = false }: { turns: SprigChatTurn[]; live?: boolean }) {
  const transcript = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const log = transcript.current
    if (log && live) log.scrollTop = log.scrollHeight
  }, [turns, live])

  return <div className="ask-sprig-transcript" role={live ? 'log' : 'region'}
    aria-label={live ? 'Conversation with Sprig' : 'Saved conversation with Sprig'} tabIndex={0} ref={transcript}>
    {turns.map((turn, index) => <div className="ask-sprig-exchange" key={turn.id}>
      <div className="ask-sprig-message ask-sprig-message--you">
        <p className="ask-sprig-speaker">You</p>
        <p>{turn.question}</p>
        {turn.preview && <img src={turn.preview} alt="Photo you shared with Sprig" />}
      </div>
      <ChatReply turn={turn} isFollowUp={index > 0} />
    </div>)}
  </div>
}
