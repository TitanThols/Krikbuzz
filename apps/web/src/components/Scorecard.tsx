import type { InningsState, MatchSnapshot } from '../api/types.ts'
import { formatOvers } from '../match/score-view.ts'
import { TableIcon } from './icons.tsx'

const DISMISSAL: Record<string, string> = {
  bowled: 'bowled',
  caught: 'caught',
  lbw: 'lbw',
  stumped: 'stumped',
  hitwicket: 'hit wicket',
  runout: 'run out',
}

const strikeRate = (runs: number, balls: number) => (balls === 0 ? '–' : ((runs / balls) * 100).toFixed(1))
const economy = (runs: number, balls: number) => (balls === 0 ? '–' : (runs / (balls / 6)).toFixed(2))

function Innings({ innings, teamName, bowlingName }: { innings: InningsState; teamName: string; bowlingName: string }) {
  const batters = Object.values(innings.batters)
  const bowlers = Object.values(innings.bowlers)
  const extras = innings.runs - batters.reduce((sum, b) => sum + b.runs, 0)
  const status = (id: string, dismissal: string | null) => {
    if (dismissal) return DISMISSAL[dismissal] ?? dismissal
    if (!innings.complete && (id === innings.striker || id === innings.nonStriker)) return 'batting'
    return 'not out'
  }
  return (
    <div className="innings">
      <h3 className="innings-title">
        {teamName} <span>innings {innings.number}</span>
        <strong>
          {innings.runs}/{innings.wickets} <span>({formatOvers(innings.legalBalls)} ov)</span>
        </strong>
      </h3>
      <div className="table-wrap">
        <table className="data-table">
          <caption className="sr-only">
            {teamName} batting, innings {innings.number}
          </caption>
          <thead>
            <tr>
              <th scope="col">Batter</th>
              <th scope="col" className="num">R</th>
              <th scope="col" className="num">B</th>
              <th scope="col" className="num">4s</th>
              <th scope="col" className="num">6s</th>
              <th scope="col" className="num">SR</th>
            </tr>
          </thead>
          <tbody>
            {batters.map((b) => (
              <tr key={b.id}>
                <th scope="row">
                  {b.id}
                  <span className={`bat-status${b.dismissal ? '' : ' in'}`}>{status(b.id, b.dismissal)}</span>
                </th>
                <td className="num strong">{b.runs}</td>
                <td className="num">{b.balls}</td>
                <td className="num">{b.fours}</td>
                <td className="num">{b.sixes}</td>
                <td className="num">{strikeRate(b.runs, b.balls)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Extras</th>
              <td className="num" colSpan={5}>
                {extras}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <caption className="sr-only">{bowlingName} bowling</caption>
          <thead>
            <tr>
              <th scope="col">Bowler</th>
              <th scope="col" className="num">O</th>
              <th scope="col" className="num">R</th>
              <th scope="col" className="num">W</th>
              <th scope="col" className="num">Econ</th>
            </tr>
          </thead>
          <tbody>
            {bowlers.map((b) => (
              <tr key={b.id}>
                <th scope="row">{b.id}</th>
                <td className="num">{formatOvers(b.legalBalls)}</td>
                <td className="num">{b.runsConceded}</td>
                <td className="num strong">{b.wickets}</td>
                <td className="num">{economy(b.runsConceded, b.legalBalls)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Full batting and bowling cards from the match snapshot (refreshed after every over while open). */
export function Scorecard({ snapshot }: { snapshot: MatchSnapshot | null }) {
  const name = (id: string) => snapshot?.teams.find((t) => t.id === id)?.name ?? id
  const innings = snapshot?.state.innings ?? []
  return (
    <section className="card" aria-labelledby="scorecard-title">
      <header className="card-head">
        <span className="icon-tile" aria-hidden="true">
          <TableIcon />
        </span>
        <div>
          <h2 id="scorecard-title" className="card-title">
            Scorecard
          </h2>
          <p className="card-sub">Batting and bowling, refreshed after every over.</p>
        </div>
      </header>
      {!snapshot && <p className="panel-state">Loading the scorecard…</p>}
      {snapshot && innings.length === 0 && <p className="panel-state">The first ball hasn’t been bowled yet.</p>}
      {[...innings].reverse().map((inn) => (
        <Innings key={inn.number} innings={inn} teamName={name(inn.battingTeam)} bowlingName={name(inn.bowlingTeam)} />
      ))}
    </section>
  )
}
