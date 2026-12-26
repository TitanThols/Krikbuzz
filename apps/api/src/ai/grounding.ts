/**
 * The guardrail shared by commentary and Ask (D-043, D-044): AI text may only
 * use numbers and names that are in the facts it was given. Anything else, a
 * made-up score, a real-world player, "his 50th wicket", is rejected and the
 * caller uses its template instead.
 */

export interface GroundingFacts {
  /** Every number the text may contain, as written ("4", "120", "7.5"). */
  numbers: Iterable<string | number>;
  /** Every person or team name the text may contain. */
  names: Iterable<string>;
}

export type GroundingResult = { ok: true } | { ok: false; reason: string };

const NUMBER_WORDS: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8',
  nine: '9', ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15',
  twenty: '20', thirty: '30', forty: '40', fifty: '50', hundred: '100', century: '100', double: '2',
  single: '1', twice: '2', once: '1',
  // Ordinals claim statistics ("his fifth boundary"). "first"/"second" are left out: everyday words.
  third: '3', fourth: '4', fifth: '5', sixth: '6', seventh: '7', eighth: '8', ninth: '9', tenth: '10',
  fiftieth: '50', hundredth: '100',
};

/**
 * Capitalised words that are not names. A capitalised word outside this list
 * and outside the allowed names is treated as an unknown name ("Kohli") and
 * rejected. Strict on purpose: a false alarm only costs a template line.
 */
const ORDINARY_CAPITALISED = new Set(
  (
    'a an and as at but by for from he his in into it its no not of off on or out over so that the their ' +
    'them then there they this to up what wow with yes oh ah ooh another big brilliant clean classy ' +
    'crunching delightful edged excellent fine four gone great huge lovely magnificent maximum neat nice ' +
    'outstanding overthrows pure quick run runs shot shot! six smashed single sharp superb terrific tidy ' +
    'top wicket wide no-ball dot bye byes leg leg-bye leg-byes bowled caught lbw stumped howzat innings ' +
    'match target chase chasing end extra extras over! boundary boundaries just right left straight full ' +
    'short good beautiful well where who how why when here now currently still after right meanwhile ' +
    'things stand looks looking all quite even only'
  ).split(' '),
);

const normaliseNumber = (n: string | number) => String(Number(n));

export function checkGrounded(text: string, facts: GroundingFacts): GroundingResult {
  const allowedNumbers = new Set([...facts.numbers].map(normaliseNumber));
  const nameTokens = new Set(
    [...facts.names].flatMap((name) => name.toLowerCase().split(/\s+/)).filter(Boolean),
  );

  for (const match of text.matchAll(/\d+(?:\.\d+)?/g)) {
    if (!allowedNumbers.has(normaliseNumber(match[0]))) return { ok: false, reason: `number ${match[0]} is not in the facts` };
  }

  const words = text.match(/[\p{L}][\p{L}'’-]*/gu) ?? [];
  for (const raw of words) {
    const word = raw.replace(/['’]s$/u, '').toLowerCase();
    const asNumber = NUMBER_WORDS[word];
    // Spelled-out numbers count as numbers ("fifty", "six"), unless the word is part of a name.
    if (asNumber !== undefined && !nameTokens.has(word) && !allowedNumbers.has(asNumber)) {
      return { ok: false, reason: `"${raw}" (${asNumber}) is not in the facts` };
    }
    const capitalised = /^\p{Lu}/u.test(raw);
    if (capitalised && !nameTokens.has(word) && !ORDINARY_CAPITALISED.has(word) && asNumber === undefined) {
      return { ok: false, reason: `"${raw}" looks like a name that is not in the facts` };
    }
  }
  return { ok: true };
}
