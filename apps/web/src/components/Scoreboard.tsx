import type { BallMessage, MatchResult, TeamSummary } from '../api/types.ts'
import { ballLabel, ballMark, ballTone } from '../feed/feed-state.ts'
import { requirement, runRate, type ScoreView } from '../match/score-view.ts'

function resultText(result: MatchResult, teams: TeamSummary[]): string {
  if (result.kind === 'tie') return 'Match tied'
  const winner = teams.find((t) => t.id === result.winner)?.name ?? result.winner
  return `${winner} won by ${result.margin} ${result.by === 'runs' ? 'run' : 'wicket'}${result.margin === 1 ? '' : 's'}`
}

export function Scoreboard({ view, thisOver }: { view: ScoreView; thisOver: BallMessage[] }) {
  const need = requirement(view)
  return (
    <section className="panel" aria-labelledby="scoreboard-title">
      <h2 id="scoreboard-title">
        Scoreboard · run {view.run} · innings {view.innings}
      </h2>
      <div className="score-teams">
        <span>{view.batting.name} batting</span>
        <span>v {view.bowling.shortName}</span>
      </div>
      <p className="score-main">
        <span className="score-total" aria-label={`${view.runs} for ${view.wickets}`}>
          {view.runs}/{view.wickets}
        </span>
        <span className="score-overs">
          {view.overs} ov <span aria-hidden="true">/ {view.maxOvers}</span>
        </span>
      </p>
      <p className="score-meta">
        <span>
          CRR <strong>{runRate(view.runs, view.legalBalls)}</strong>
        </span>
        {view.target !== null && (
          <span>
            Target <strong>{view.target}</strong>
          </span>
        )}
        {view.firstInnings && (
          <span>
            {view.firstInnings.team.shortName}{' '}
            <strong>
              {view.firstInnings.runs}/{view.firstInnings.wickets}
            </strong>{' '}
            ({view.firstInnings.overs})
          </span>
        )}
      </p>
      {need && need.runs > 0 && (
        <p className="score-need">
          Need {need.runs} off {need.balls} {need.balls === 1 ? 'ball' : 'balls'}
        </p>
      )}
      {view.phase === 'innings_break' && <p className="score-need">Innings break: the chase starts next ball</p>}
      {view.result && <p className="result">{resultText(view.result, [view.batting, view.bowling])}</p>}

      {thisOver.length > 0 && (
        <div className="this-over">
          <span className="this-over-label">Over {thisOver[0].over + 1}</span>
          <ol className="chips" aria-label={`Over ${thisOver[0].over + 1}: ${thisOver.map(ballMark).join(', ')}`}>
            {thisOver.map((b) => (
              <li key={b.seq} className={`chip tone-${ballTone(b)}`} title={ballLabel(b)}>
                {ballMark(b)}
              </li>
            ))}
          </ol>
        </div>
      )}

      {(view.striker || view.bowler) && (
        <dl className="crease">
          {[view.striker, view.nonStriker].map(
            (b, i) =>
              b && (
                <div key={b.name}>
                  <dt className={i === 0 ? 'on-strike' : undefined}>
                    {b.name}
                    {i === 0 && <span className="sr-only"> (on strike)</span>}
                  </dt>
                  <dd>
                    {b.runs} ({b.balls})
                  </dd>
                </div>
              ),
          )}
          {view.bowler && (
            <div>
              <dt>Bowling: {view.bowler.name}</dt>
              <dd>
                {view.bowler.wickets}-{view.bowler.runs} ({view.bowler.overs})
              </dd>
            </div>
          )}
        </dl>
      )}
    </section>
  )
}
