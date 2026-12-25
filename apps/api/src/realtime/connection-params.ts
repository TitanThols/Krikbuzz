/** Largest value a Postgres `integer` seq can hold. */
const MAX_SEQ = 2_147_483_647;

export type ConnectionParams =
  | { ok: true; matchId: string; since: number | null }
  | { ok: false; error: string };

/**
 * Parses `/ws?matchId=<id>&since=<seq>` (D-007):
 * - `matchId` is required.
 * - `since` missing → null: live balls only, no replay.
 * - `since` present → must be a non-negative integer; otherwise an error.
 * Pure, so every rule is unit-tested without a socket.
 */
export function parseConnectionParams(url: string | undefined): ConnectionParams {
  const query = new URL(url ?? '/', 'http://localhost').searchParams;
  const matchId = query.get('matchId');
  if (!matchId) return { ok: false, error: 'matchId is required' };

  const rawSince = query.get('since');
  if (rawSince === null) return { ok: true, matchId, since: null };
  if (!/^\d+$/.test(rawSince) || Number(rawSince) > MAX_SEQ) {
    return { ok: false, error: 'since must be a non-negative integer' };
  }
  return { ok: true, matchId, since: Number(rawSince) };
}
