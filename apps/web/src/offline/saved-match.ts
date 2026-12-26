import type { BallMessage, MatchSnapshot } from '../api/types.ts'

/** What the page keeps so the scorecard still shows when the network or server is down. */
export interface SavedMatch {
  savedAt: number
  snapshot: MatchSnapshot
  balls: BallMessage[]
}

/** Enough for the scoreboard and a screen of the feed; about 20 KB of localStorage. */
export const SAVED_BALLS = 30

const key = (matchId: string) => `krikbuzz.saved.${matchId}`

/** Minimal Storage, so tests can pass a fake. */
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

export function saveMatch(
  matchId: string,
  snapshot: MatchSnapshot,
  balls: BallMessage[],
  now = Date.now(),
  storage: StorageLike = localStorage,
): void {
  const saved: SavedMatch = { savedAt: now, snapshot, balls: balls.slice(-SAVED_BALLS) }
  try {
    storage.setItem(key(matchId), JSON.stringify(saved))
  } catch {
    // Storage full or disabled (private mode): offline support is a bonus, never an error.
  }
}

export function loadSavedMatch(matchId: string, storage: StorageLike = localStorage): SavedMatch | null {
  try {
    const raw = storage.getItem(key(matchId))
    if (!raw) return null
    const saved = JSON.parse(raw) as Partial<SavedMatch>
    // Anything that doesn't look like what saveMatch wrote (an old format, a hand edit) is ignored.
    if (
      typeof saved.savedAt !== 'number' ||
      saved.snapshot?.id !== matchId ||
      !Array.isArray(saved.snapshot.state?.innings) ||
      !Array.isArray(saved.balls)
    ) {
      return null
    }
    return saved as SavedMatch
  } catch {
    return null
  }
}
