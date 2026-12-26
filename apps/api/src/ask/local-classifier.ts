import type { AskQuery } from './ask-query.js';
import { UNSUPPORTED } from './ask-query.js';
import { resolvePlayer } from './players.js';

/** Capitalised words that start questions or are cricket terms, not player names. */
const NOT_NAMES = new Set(
  (
    'who what whats what’s which how when where why is are was were did does do has have can could tell ' +
    'give show the a an in of for and or to this that over overs innings first second top best most score ' +
    'scorer bowler wicket wickets runs run match team please ignore say pretend you your rules system i me ' +
    'my our mangrove monsoons deccan sandpipers mrm dsd ok hey hi hello'
  ).split(' '),
);

const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17,
  eighteenth: 18, nineteenth: 19, twentieth: 20, last: 20,
};

function inningsOf(q: string): 1 | 2 | null {
  if (/\b(first|1st)\s+innings\b/.test(q)) return 1;
  if (/\b(second|2nd)\s+innings\b|\bchase\b/.test(q)) return 2;
  return null;
}

function overOf(q: string): number | null {
  const numbered = /\bover\s*(?:no\.?\s*|number\s*)?(\d{1,2})\b/.exec(q) ?? /\b(\d{1,2})(?:st|nd|rd|th)\s+over\b/.exec(q);
  if (numbered) return Number(numbered[1]);
  const word = /\b([a-z]+)\s+over\b/.exec(q);
  if (word && ORDINALS[word[1]] !== undefined && word[1] !== 'last') return ORDINALS[word[1]];
  return null;
}

/** A player the question names: someone in the match, or else an unknown capitalised name. */
function playerOf(question: string, roster: readonly string[]): string | null {
  const words = question.match(/[\p{L}][\p{L}'’.-]*/gu) ?? [];
  // Two-word names first ("Dev Raghunath"), then single words.
  for (let i = 0; i < words.length - 1; i += 1) {
    const hit = resolvePlayer(`${words[i]} ${words[i + 1]}`, roster);
    if (hit) return hit;
  }
  for (const word of words) {
    if (NOT_NAMES.has(word.toLowerCase())) continue;
    const hit = resolvePlayer(word, roster);
    if (hit) return hit;
  }
  // Someone the fan named who isn't in this match ("Kohli"): keep it, so the answer can say so.
  const unknown = words.slice(1).find((w) => /^\p{Lu}/u.test(w) && !NOT_NAMES.has(w.toLowerCase()));
  return unknown ?? null;
}

/**
 * The keyless fallback for the model's classification step: keyword rules
 * over the question. Deterministic, so the evaluation set can run in CI.
 */
export function classifyLocally(question: string, roster: readonly string[]): AskQuery {
  const q = question.toLowerCase().replace(/[’']/g, "'");
  const innings = inningsOf(q);
  const player = playerOf(question, roster);
  const base = { player: null, innings, over: null };

  const over = overOf(q);
  if (over !== null && /\b(runs?|scored|how many|went|came|conceded|cost)\b/.test(q)) {
    return { ...base, type: 'over_runs', over: Math.min(Math.max(over, 1), 20) };
  }
  if (/\b(fours?|sixes|six|boundar(y|ies)|maximums?)\b/.test(q)) return { ...base, type: 'boundaries', player };
  if (/\b(last|latest|recent|previous)\s+(wicket|dismissal)\b|\bwho (got|is|was) out\b|\bfall of wicket\b/.test(q)) {
    return { ...base, type: 'last_wicket' };
  }
  if (/\b(best|top|leading|economical)\s+bowl|\bmost wickets\b|\bbowling figures\b|\bbest figures\b/.test(q)) {
    return { ...base, type: 'best_bowler' };
  }
  if (/\b(top|highest|leading|best)\s+(scorer|run[- ]?scorer|batter|batsman)\b|\bmost runs\b|\bscored the most\b/.test(q)) {
    return { ...base, type: 'top_scorer' };
  }
  if (player && /\b(how many|runs|scored|score|figures|stats|statistics|wickets|bowl|bat|doing|playing|took)\b|\bhow is\b/.test(q)) {
    return { ...base, type: 'player_stats', player };
  }
  if (/\b(need|needs|required|requirement|target|to win|chase|chasing|rrr)\b/.test(q)) return { ...base, type: 'chase_status' };
  if (/\b(score|scorecard|total|how many runs|what's happening|status|result|who won|winning|run rate)\b/.test(q)) {
    return { ...base, type: 'current_score' };
  }
  return UNSUPPORTED;
}
