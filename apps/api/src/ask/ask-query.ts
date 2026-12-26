/**
 * The only questions Ask the match can answer (D-044). The model's job is to
 * map a fan's question onto one of these, nothing more: it never sees the
 * database and never produces numbers that reach the fan.
 */
export const QUERY_TYPES = [
  'current_score',
  'top_scorer',
  'best_bowler',
  'player_stats',
  'over_runs',
  'chase_status',
  'last_wicket',
  'boundaries',
  'unsupported',
] as const;
export type QueryType = (typeof QUERY_TYPES)[number];

export interface AskQuery {
  type: QueryType;
  /** A player's name as the fan wrote it (player_stats, boundaries); resolved against the squads later. */
  player: string | null;
  /** 1 or 2; null means "the current innings" (or the whole match for top scorer / best bowler). */
  innings: 1 | 2 | null;
  /** The over as fans count it: 1 is the first over. Only for over_runs. */
  over: number | null;
}

export const UNSUPPORTED: AskQuery = { type: 'unsupported', player: null, innings: null, over: null };

/** Strict JSON schema for the model's structured output (every field required, nothing extra). */
export const ASK_QUERY_SCHEMA = {
  type: 'object',
  properties: {
    type: { type: 'string', enum: [...QUERY_TYPES] },
    player: { type: ['string', 'null'] },
    innings: { type: ['integer', 'null'], enum: [1, 2, null] },
    over: { type: ['integer', 'null'] },
  },
  required: ['type', 'player', 'innings', 'over'],
  additionalProperties: false,
} as const;

/**
 * Validates anything (the model's output) against the schema by hand, so a
 * provider that ignores structured output still can't smuggle in an odd
 * shape. Returns null when invalid.
 */
export function parseAskQuery(value: unknown): AskQuery | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const keys = Object.keys(v).sort().join(',');
  if (keys !== 'innings,over,player,type') return null;
  if (!QUERY_TYPES.includes(v.type as QueryType)) return null;
  if (v.player !== null && (typeof v.player !== 'string' || v.player.trim() === '' || v.player.length > 60)) return null;
  if (v.innings !== null && v.innings !== 1 && v.innings !== 2) return null;
  if (v.over !== null && (!Number.isInteger(v.over) || (v.over as number) < 1 || (v.over as number) > 20)) return null;
  const query: AskQuery = {
    type: v.type as QueryType,
    player: v.player === null ? null : (v.player as string).trim(),
    innings: v.innings as 1 | 2 | null,
    over: v.over as number | null,
  };
  // Required parameters for the types that need them.
  if (query.type === 'player_stats' && !query.player) return null;
  if (query.type === 'over_runs' && query.over === null) return null;
  return query;
}
