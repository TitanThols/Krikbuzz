import { Scoreboard } from './components/Scoreboard.tsx'
import { fromSnapshot } from './match/score-view.ts'
import { useSnapshot } from './match/useSnapshot.ts'

const MATCH_ID = 'demo'

function App() {
  const { state, reload } = useSnapshot(MATCH_ID)

  return (
    <>
      <header className="app-header">
        <h1 className="brand">
          Krikbuzz <span>Live</span>
        </h1>
      </header>
      <main className="layout">
        {state.status === 'loading' && (
          <section className="panel" aria-busy="true">
            <p className="panel-state">Loading the match…</p>
          </section>
        )}
        {state.status === 'error' && (
          <section className="panel" role="alert">
            <p className="panel-state error">{state.message}</p>
            <button type="button" onClick={reload}>
              Try again
            </button>
          </section>
        )}
        {state.status === 'ready' && <Scoreboard view={fromSnapshot(state.snapshot)} />}
      </main>
    </>
  )
}

export default App
