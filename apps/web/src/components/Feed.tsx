import type { BallMessage } from '../api/types.ts'
import { ballDescription, ballLabel, ballMark, ballTone } from '../feed/feed-state.ts'
import type { CommentaryBySeq } from '../feed/commentary-state.ts'
import type { ConnectionStatus } from '../feed/connection.ts'

/** How many balls the feed lists. */
const VISIBLE = 30

interface Props {
  balls: BallMessage[]
  status: ConnectionStatus
  error: string | null
  commentary: CommentaryBySeq
}

export function Feed({ balls, status, error, commentary }: Props) {
  const newestFirst = balls.slice(-VISIBLE).reverse()
  return (
    <section className="panel" aria-labelledby="feed-title">
      <h2 id="feed-title">Ball by ball</h2>
      {error && (
        <p className="panel-state error" role="alert">
          {error}
        </p>
      )}
      {!error && balls.length === 0 && (
        <p className="panel-state">
          {status === 'live' ? 'Waiting for the next ball…' : 'Connecting to the live feed…'}
        </p>
      )}
      {newestFirst.length > 0 && (
        <ol className="feed" reversed>
          {newestFirst.map((ball) => (
            <li key={ball.seq} className={`feed-row tone-${ballTone(ball)}`} data-seq={ball.seq}>
              <span className="feed-over">{ballLabel(ball)}</span>
              <span className="feed-body">
                <span className="feed-desc">{ballDescription(ball)}</span>
                <span className="feed-who">
                  {ball.bowler} to {ball.striker}
                </span>
              </span>
              <span className="chip" aria-hidden="true">
                {ballMark(ball)}
              </span>
              <span className="feed-score">
                {ball.score.runs}/{ball.score.wickets}
              </span>
              {/* Commentary gets its own row under the ball, so it stays readable at 360px. */}
              {commentary[ball.seq] && (
                <p className="feed-comment">
                  {commentary[ball.seq].source === 'llm' && (
                    <abbr className="ai-tag" title="Written by AI and checked against this ball's facts">
                      AI
                    </abbr>
                  )}
                  {commentary[ball.seq].text}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
