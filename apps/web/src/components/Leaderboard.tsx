import type { LeaderboardState } from '../predictions/useLeaderboard.ts'

interface Props {
  state: LeaderboardState
  currentUserId: string | null
  onRetry: () => void
}

export function Leaderboard({ state, currentUserId, onRetry }: Props) {
  return (
    <section className="panel leaderboard" aria-labelledby="board-title">
      <h2 id="board-title">Leaderboard</h2>
      {state.status === 'loading' && (
        <p className="panel-state" aria-busy="true">
          Loading the leaderboard…
        </p>
      )}
      {state.status === 'error' && (
        <div role="alert">
          <p className="panel-state error">{state.message}</p>
          <button type="button" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}
      {state.status === 'ready' && state.entries.length === 0 && (
        <p className="panel-state">No points yet. Predict an over to get on the board.</p>
      )}
      {state.status === 'ready' && state.entries.length > 0 && (
        <table className="board">
          <caption className="sr-only">Top fans by prediction points, updated after every over</caption>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Fan</th>
              <th scope="col" className="num">
                Points
              </th>
              <th scope="col" className="num">
                Hits
              </th>
            </tr>
          </thead>
          <tbody>
            {state.entries.map((e) => (
              <tr key={e.userId} className={e.userId === currentUserId ? 'me' : undefined}>
                <td className="num">{e.rank}</td>
                <td className="board-name">
                  {e.name}
                  {e.userId === currentUserId && <span className="sr-only"> (you)</span>}
                </td>
                <td className="num">{e.points}</td>
                <td className="num">
                  {e.correct}/{e.predictions}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
