import type { CommentaryFacts } from './commentary-facts.js';

const WICKET_PHRASES: Record<string, string> = {
  bowled: 'is bowled',
  caught: 'is caught',
  lbw: 'is trapped lbw',
  stumped: 'is stumped',
  hitwicket: 'is out hit wicket',
  runout: 'is run out',
};

/** Picks a variant from the facts hash: deterministic, but not the same line every time. */
const pick = (hash: string, options: string[]) => options[parseInt(hash.slice(0, 8), 16) % options.length];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * The fallback line: built only from the facts, so it is always true. Used
 * when there is no API key, the model is slow or fails, or its line fails
 * the grounding check.
 */
export function templateLine(f: CommentaryFacts, hash: string): string {
  const { bowler: b, striker: s } = f;
  switch (f.event) {
    case 'wicket': {
      const out = f.wicket!;
      return pick(hash, [
        `OUT! ${out.playerOut} ${WICKET_PHRASES[out.kind] ?? 'is out'}, and ${b} celebrates.`,
        `Wicket! ${out.playerOut} ${WICKET_PHRASES[out.kind] ?? 'is out'}. ${f.battingTeam} are ${f.score.runs}/${f.score.wickets}.`,
      ]);
    }
    case 'six':
      return pick(hash, [`SIX! ${s} sends ${b} into the stands.`, `SIX! ${s} clears the rope with ease off ${b}.`]);
    case 'four':
      return pick(hash, [`FOUR! ${s} finds the gap off ${b}.`, `FOUR! ${s} beats the field, ${b} can only watch.`]);
    case 'wide':
      return `Wide from ${b}, ${plural(f.extraRuns, 'run')} added.`;
    case 'noball':
      return `No-ball from ${b}! ${plural(f.runs, 'run')} from the delivery.`;
    case 'bye':
      return `${plural(f.extraRuns, 'bye')} as the ball beats everyone.`;
    case 'legbye':
      return `Off the pad, ${plural(f.extraRuns, 'leg-bye')}.`;
    case 'runs':
      return pick(hash, [`${s} works ${b} away for ${plural(f.batterRuns, 'run')}.`, `${s} picks up ${plural(f.batterRuns, 'run')} off ${b}.`]);
    case 'dot':
      return pick(hash, [`${b} to ${s}, no run.`, `Dot ball. ${b} beats ${s}.`, `${s} defends ${b} solidly.`]);
  }
}
