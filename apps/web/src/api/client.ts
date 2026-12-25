import type { MatchSnapshot } from './types.ts'

/** Relative URLs only: in dev Vite proxies /api, in production NestJS serves both (D-015). */
export async function fetchSnapshot(matchId: string, signal?: AbortSignal): Promise<MatchSnapshot> {
  const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}`, { signal })
  if (!res.ok) throw new Error(`Could not load the match (HTTP ${res.status})`)
  return (await res.json()) as MatchSnapshot
}
