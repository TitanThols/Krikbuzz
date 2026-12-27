import { useEffect, useState } from 'react'
import { useAsk } from './ask/useAsk.ts'
import { useChat } from './chat/useChat.ts'
import { ASK_INPUT_ID, AskPanel } from './components/AskPanel.tsx'
import { ChatPanel } from './components/ChatPanel.tsx'
import { ConnectionBadge } from './components/ConnectionBadge.tsx'
import { Feed } from './components/Feed.tsx'
import { BallLogo, ChatIcon, ListIcon, SparkIcon, TableIcon, TrophyIcon } from './components/icons.tsx'
import { Leaderboard, TopFans } from './components/Leaderboard.tsx'
import { MatchHero } from './components/MatchHero.tsx'
import { PredictionPanel } from './components/PredictionPanel.tsx'
import { Scorecard } from './components/Scorecard.tsx'
import { tabId } from './components/tab-ids.ts'
import { TabList, TabPanel, type TabSpec } from './components/Tabs.tsx'
import { announcement } from './feed/feed-state.ts'
import { useSession } from './auth/useSession.ts'
import { useMatch } from './match/useMatch.ts'
import { targetOver } from './predictions/target-over.ts'
import { useLeaderboard } from './predictions/useLeaderboard.ts'
import { usePredictions } from './predictions/usePredictions.ts'

const MATCH_ID = 'demo'

type Tab = 'commentary' | 'scorecard' | 'leaderboard' | 'chat'
const TABS: TabSpec<Tab>[] = [
  { id: 'commentary', label: 'Commentary', icon: <ListIcon /> },
  { id: 'scorecard', label: 'Scorecard', icon: <TableIcon /> },
  { id: 'leaderboard', label: 'Leaderboard', icon: <TrophyIcon /> },
  { id: 'chat', label: 'Fan chat', icon: <ChatIcon /> },
]

function App() {
  const match = useMatch(MATCH_ID)
  const { snapshotState, view, balls } = match
  const { session, setSession, logOut } = useSession()
  const board = useLeaderboard(MATCH_ID, match.leaderboard)
  const predictions = usePredictions(MATCH_ID, session, logOut, match.leaderboard?.afterSeq ?? 0)
  const chat = useChat(MATCH_ID, session, logOut, match.chat)
  const ask = useAsk(MATCH_ID, session, logOut)
  const [tab, setTab] = useState<Tab>('commentary')
  const snapshot = snapshotState.status === 'ready' ? snapshotState.snapshot : null
  const latest = balls.length > 0 ? balls[balls.length - 1] : null
  const target = targetOver(latest, snapshot)

  // The scorecard comes from the snapshot: while its tab is open, refresh it as each over ends.
  const overKey = latest ? `${latest.run}-${latest.innings}-${latest.over}-${latest.overComplete}` : ''
  const { reload } = match
  useEffect(() => {
    if (tab === 'scorecard') reload()
  }, [tab, overKey, reload])

  // Screen readers hear wickets and over endings only (aria-live below): the
  // newest such ball that arrived live, not one replayed on page load.
  let spoken = ''
  for (let i = balls.length - 1; i >= 0 && view && balls[i].seq > match.announceAfterSeq; i--) {
    const ball = balls[i]
    const team = view.batting.id === ball.battingTeam ? view.batting.name : view.bowling.name
    const text = announcement(ball, team)
    if (text) {
      spoken = text
      break
    }
  }

  function jumpToAsk() {
    const el = document.getElementById(session ? ASK_INPUT_ID : 'ask')
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el?.focus({ preventScroll: true })
  }

  function openLeaderboard() {
    setTab('leaderboard')
    document.getElementById(tabId('leaderboard'))?.focus()
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to the match
      </a>
      <header className="topbar">
        <div className="container topbar-inner">
          <h1 className="brand">
            <span className="brand-mark" aria-hidden="true">
              <BallLogo size={24} />
            </span>
            <span>
              Krikbuzz <span className="brand-accent">Live</span>
            </span>
          </h1>
          <div className="topbar-end">
            <ConnectionBadge status={match.status} />
            {session && (
              <p className="whoami">
                <span className="sr-only">Logged in as </span>
                <span className="whoami-name">{session.user.name}</span>
                <button type="button" className="link-button" onClick={logOut}>
                  Log out
                </button>
              </p>
            )}
            <button type="button" className="btn-outline ask-jump" onClick={jumpToAsk} aria-label="Ask the match">
              <SparkIcon size={14} />
              <span>Ask the match</span>
            </button>
          </div>
        </div>
      </header>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {spoken}
      </p>
      <main id="main" className="container page" tabIndex={-1}>
        <nav className="crumbs" aria-label="Breadcrumb">
          <ol>
            <li>Match centre</li>
            <li aria-current="page">T20 demo</li>
          </ol>
          {view && <span className="crumbs-meta">Run {view.run} / T20</span>}
        </nav>

        {snapshotState.status === 'loading' && !view && (
          <section className="card" aria-busy="true">
            <p className="panel-state">Loading the match…</p>
          </section>
        )}
        {match.offlineSince !== null && (
          <section className="card offline-banner" role="status">
            <p>
              You’re offline. This is the scorecard saved at{' '}
              <time dateTime={new Date(match.offlineSince).toISOString()}>
                {new Date(match.offlineSince).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </time>
              . It goes live again as soon as the connection is back.
            </p>
            <button type="button" onClick={match.reload}>
              Try again
            </button>
          </section>
        )}
        {snapshotState.status === 'error' && !view && (
          <section className="card" role="alert">
            <p className="panel-state error">{snapshotState.message}</p>
            <button type="button" onClick={match.reload}>
              Try again
            </button>
          </section>
        )}

        {view && (
          <>
            <MatchHero view={view} />
            <TabList tabs={TABS} active={tab} onChange={setTab} label="Match sections" />
            <div className="grid">
              <div className="main-col">
                <TabPanel id="commentary" active={tab === 'commentary'}>
                  <Feed balls={balls} status={match.status} error={match.feedError} commentary={match.commentary} />
                </TabPanel>
                <TabPanel id="scorecard" active={tab === 'scorecard'}>
                  <Scorecard snapshot={match.scorecard} />
                </TabPanel>
                <TabPanel id="leaderboard" active={tab === 'leaderboard'}>
                  <Leaderboard state={board.state} currentUserId={session?.user.id ?? null} onRetry={board.retry} />
                </TabPanel>
                <TabPanel id="chat" active={tab === 'chat'}>
                  <ChatPanel
                    session={session}
                    messages={chat.messages}
                    historyError={chat.historyError}
                    send={chat.send}
                    onSend={chat.post}
                  />
                </TabPanel>
              </div>
              <aside className="side-col" aria-label="Play along">
                <PredictionPanel
                  session={session}
                  onSession={setSession}
                  target={target}
                  run={latest?.run ?? snapshot?.run ?? 1}
                  mine={predictions.mine}
                  submit={predictions.submit}
                  onPredict={predictions.predict}
                />
                <AskPanel session={session} exchanges={ask.exchanges} state={ask.state} onAsk={ask.ask} />
                <TopFans state={board.state} currentUserId={session?.user.id ?? null} onOpen={openLeaderboard} />
              </aside>
            </div>
          </>
        )}
      </main>
      <footer className="container footer">
        <p>Simulated T20 demo · a new ball every 2.5 s · commentary and answers checked against the scorecard</p>
      </footer>
    </>
  )
}

export default App
