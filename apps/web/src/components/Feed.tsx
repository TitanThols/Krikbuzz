import { useState } from 'react'
import type { BallMessage } from '../api/types.ts'
import type { CommentaryBySeq } from '../feed/commentary-state.ts'
import type { ConnectionStatus } from '../feed/connection.ts'
import { ballDescription, ballLabel, ballMark, ballTone } from '../feed/feed-state.ts'
import { ListIcon } from './icons.tsx'

/** How many balls the feed lists. */
const VISIBLE = 30

interface Props {
  balls: BallMessage[]
  status: ConnectionStatus
  error: string | null
  commentary: CommentaryBySeq
}

const isHighlight = (ball: BallMessage) => ballTone(ball) === 'wicket' || ballTone(ball) === 'boundary'

export function Feed({ balls, status, error, commentary }: Props) {
  const [highlights, setHighlights] = useState(false)
  const recent = balls.slice(-VISIBLE).reverse()
  const shown = highlights ? recent.filter(isHighlight) : recent
  const lastSix = balls.slice(-6)
  const newest = recent[0]?.seq

  return (
    <section className="card feed-card" aria-labelledby="feed-title">
      <header className="card-head">
        <span className="icon-tile" aria-hidden="true">
          <ListIcon />
        </span>
        <div>
          <h2 id="feed-title" className="card-title">
            Ball-by-ball commentary
          </h2>
          <p className="card-sub">Latest deliveries first.</p>
        </div>
        <span className={`pill ${status === 'live' ? 'pill-live' : 'pill-muted'}`}>
          <span className="dot" aria-hidden="true" />
          {status === 'live' ? 'Live feed' : status === 'offline' ? 'Offline' : 'Connecting'}
        </span>
      </header>

      {lastSix.length > 0 && (
        <div className="last-six">
          <span>Last six balls</span>
          <ol className="chips" aria-label={`Last six balls, oldest first: ${lastSix.map(ballMark).join(', ')}`}>
            {lastSix.map((b) => (
              <li key={b.seq} className={`chip tone-${ballTone(b)}`} title={ballLabel(b)} aria-hidden="true">
                {ballMark(b)}
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="filters" role="group" aria-label="Show">
        <button type="button" className="filter" aria-pressed={!highlights} onClick={() => setHighlights(false)}>
          All balls
        </button>
        <button type="button" className="filter" aria-pressed={highlights} onClick={() => setHighlights(true)}>
          Highlights
        </button>
      </div>

      {error && (
        <p className="panel-state error" role="alert">
          {error}
        </p>
      )}
      {!error && balls.length === 0 && (
        <p className="panel-state">{status === 'live' ? 'Waiting for the next ball…' : 'Connecting to the live feed…'}</p>
      )}
      {!error && balls.length > 0 && shown.length === 0 && (
        <p className="panel-state">No boundaries or wickets in the last {VISIBLE} balls.</p>
      )}

      {shown.length > 0 && (
        <ol className="feed">
          {shown.map((ball) => {
            const line = commentary[ball.seq]
            return (
              <li
                key={ball.seq}
                className={`feed-row tone-${ballTone(ball)}${ball.seq === newest ? ' latest' : ''}`}
                data-seq={ball.seq}
              >
                <span className="feed-over">{ballLabel(ball)}</span>
                <span className={`chip tone-${ballTone(ball)}`} aria-hidden="true">
                  {ballMark(ball)}
                </span>
                <div className="feed-body">
                  <p className="feed-title">
                    {ballDescription(ball)}
                    {ball.seq === newest && <span className="tag">Latest</span>}
                  </p>
                  {line && (
                    <p className="feed-comment">
                      {line.source === 'llm' && (
                        <abbr className="ai-tag" title="Written by AI and checked against this ball's facts">
                          AI
                        </abbr>
                      )}
                      {line.text}
                    </p>
                  )}
                  <p className="feed-who">
                    {ball.bowler} to {ball.striker}
                  </p>
                </div>
                <span className="feed-score">
                  {ball.score.runs}/{ball.score.wickets}
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
