import type { MatchResult, TeamSummary } from '../api/types.ts'
import { requirement, runRate, type ScoreView } from '../match/score-view.ts'
import { BroadcastIcon, PulseIcon } from './icons.tsx'
import { TeamCrest } from './TeamCrest.tsx'

function resultText(result: MatchResult, teams: TeamSummary[]): string {
  if (result.kind === 'tie') return 'Match tied'
  const winner = teams.find((t) => t.id === result.winner)?.name ?? result.winner
  return `${winner} won by ${result.margin} ${result.by === 'runs' ? 'run' : 'wicket'}${result.margin === 1 ? '' : 's'}`
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** One row of the tracker: label, value, and a bar (the numbers are in the text; the bar is decoration). */
function TrackerRow({ label, value, of, fill }: { label: string; value: string; of?: string; fill?: number }) {
  return (
    <div className="tracker-row">
      <div className="tracker-line">
        <span>{label}</span>
        <strong>
          {value}
          {of && <span className="tracker-of"> / {of}</span>}
        </strong>
      </div>
      {fill !== undefined && (
        <div className="bar" aria-hidden="true">
          <span style={{ width: `${Math.min(100, Math.max(0, fill * 100))}%` }} />
        </div>
      )}
    </div>
  )
}

function Tracker({ view }: { view: ScoreView }) {
  const totalBalls = view.maxOvers * 6
  if (view.result) {
    return (
      <aside className="tracker" aria-label="Result">
        <p className="tracker-title">
          <PulseIcon /> Result
        </p>
        <p className="tracker-headline">{resultText(view.result, [view.batting, view.bowling])}</p>
        <TrackerRow label="Run rate" value={runRate(view.runs, view.legalBalls)} />
      </aside>
    )
  }
  if (view.phase === 'innings_break') {
    return (
      <aside className="tracker" aria-label="Innings break">
        <p className="tracker-title">
          <PulseIcon /> Innings break
        </p>
        <p className="tracker-headline">
          {view.bowling.shortName} need {view.runs + 1} to win
        </p>
        <TrackerRow label="Run rate" value={runRate(view.runs, view.legalBalls)} />
      </aside>
    )
  }
  const need = requirement(view)
  if (need && view.target !== null) {
    const rrr = need.balls > 0 ? (need.runs / (need.balls / 6)).toFixed(2) : '–'
    return (
      <aside className="tracker" aria-label="Chase tracker">
        <p className="tracker-title">
          <PulseIcon /> Chase tracker <span className="pill pill-muted">Target {view.target}</span>
        </p>
        <p className="tracker-headline">
          {need.runs > 0 ? `${need.runs} needed off ${plural(need.balls, 'ball')}` : 'Scores level'}
        </p>
        <TrackerRow label="Runs scored" value={String(view.runs)} of={String(view.target)} fill={view.runs / view.target} />
        <TrackerRow label="Balls used" value={String(view.legalBalls)} of={String(totalBalls)} fill={view.legalBalls / totalBalls} />
        <TrackerRow label="Required run rate" value={rrr} />
      </aside>
    )
  }
  return (
    <aside className="tracker" aria-label="Innings tracker">
      <p className="tracker-title">
        <PulseIcon /> Innings tracker
      </p>
      <p className="tracker-headline">
        {view.batting.shortName} {view.runs}/{view.wickets} after {view.overs} overs
      </p>
      <TrackerRow label="Balls used" value={String(view.legalBalls)} of={String(totalBalls)} fill={view.legalBalls / totalBalls} />
      <TrackerRow label="Current run rate" value={runRate(view.runs, view.legalBalls)} />
      <TrackerRow label="Wickets in hand" value={String(10 - view.wickets)} />
    </aside>
  )
}

/** The match header: fixture, both scores, the tracker and who's at the crease. */
export function MatchHero({ view }: { view: ScoreView }) {
  // The fixture reads in batting order, so the title doesn't flip when the chase starts.
  const [home, away] = view.innings === 1 ? [view.batting, view.bowling] : [view.bowling, view.batting]
  const status = view.result ? 'Result' : view.phase === 'innings_break' ? 'Innings break' : 'Live demo'
  const battingMeta = view.result
    ? `${view.overs} ov`
    : `${view.overs} ov · ${view.innings === 2 ? 'Chasing' : 'Batting'}`
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-main">
        <p className="hero-kicker">
          <span className={`pill ${view.result ? 'pill-muted' : 'pill-live'}`}>
            {!view.result && <BroadcastIcon size={12} />}
            {status}
          </span>
          <span>
            T20 · Run {view.run} · Innings {view.innings}
          </span>
        </p>
        <h2 id="hero-title" className="hero-title">
          {home.name} <span className="vs">vs</span> {away.name}
        </h2>

        <div className="hero-teams">
          <div className="team">
            <div className="team-id">
              <TeamCrest team={view.batting} opponent={view.bowling} />
              <div>
                <p className="team-short">{view.batting.shortName}</p>
                <p className="team-name">{view.batting.name}</p>
              </div>
            </div>
            <p className="team-score" aria-label={`${view.batting.name}: ${view.runs} for ${view.wickets}`}>
              {view.runs}/{view.wickets}
            </p>
            <p className="team-meta">{battingMeta}</p>
          </div>

          <span className="vs-badge" aria-hidden="true">
            vs
          </span>

          <div className="team">
            <div className="team-id">
              <TeamCrest team={view.bowling} opponent={view.batting} />
              <div>
                <p className="team-short">{view.bowling.shortName}</p>
                <p className="team-name">{view.bowling.name}</p>
              </div>
            </div>
            {view.firstInnings ? (
              <>
                <p
                  className="team-score"
                  aria-label={`${view.firstInnings.team.name}: ${view.firstInnings.runs} for ${view.firstInnings.wickets}`}
                >
                  {view.firstInnings.runs}/{view.firstInnings.wickets}
                </p>
                <p className="team-meta">{view.firstInnings.overs} ov · 1st innings</p>
              </>
            ) : (
              <>
                <p className="team-score team-score-pending">–</p>
                <p className="team-meta">Yet to bat</p>
              </>
            )}
          </div>
        </div>

        {(view.striker || view.bowler) && !view.result && (
          <dl className="crease">
            {[view.striker, view.nonStriker].map(
              (b, i) =>
                b && (
                  <div key={b.name}>
                    <dt>
                      {b.name}
                      {i === 0 && (
                        <>
                          <span className="on-strike" aria-hidden="true">
                            *
                          </span>
                          <span className="sr-only"> (on strike)</span>
                        </>
                      )}
                    </dt>
                    <dd>
                      {b.runs} <span>({b.balls})</span>
                    </dd>
                  </div>
                ),
            )}
            {view.bowler && (
              <div>
                <dt>
                  <span className="crease-role">Bowling</span> {view.bowler.name}
                </dt>
                <dd>
                  {view.bowler.wickets}-{view.bowler.runs} <span>({view.bowler.overs})</span>
                </dd>
              </div>
            )}
          </dl>
        )}
      </div>
      <Tracker view={view} />
    </section>
  )
}
