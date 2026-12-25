/**
 * Turns chat text into forms a word list can match despite disguises:
 * "F.U.C.K", "f u c k", "fuuuck", "f@ck", "ƒück" and Cyrillic look-alikes.
 * Devanagari is kept as is (its vowel signs are part of the word).
 */

/** Symbols and digits used as letters, applied only inside tokens that contain a letter. */
const LEET: Record<string, string> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b',
  '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't',
};

/** Cyrillic, Greek and other letters that look like Latin ones (NFKD leaves them alone). */
const CONFUSABLES: Record<string, string> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', к: 'k', і: 'i', ѕ: 's', ԁ: 'd', ս: 'u',
  ƒ: 'f', ß: 'ss',
  α: 'a', ο: 'o', ε: 'e', ι: 'i', κ: 'k', ν: 'v', τ: 't', υ: 'u',
};

export interface NormalizedText {
  /** Lower-cased words with symbols mapped to letters; `*` kept as a wildcard. */
  tokens: string[];
  /** The same with repeated letters collapsed ("fuuuck" → "fuck"). */
  collapsed: string[];
  /** Every collapsed token run together: catches "f u c k" and "f.u.c.k". */
  squashed: string;
}

export function collapseRepeats(word: string): string {
  return word.replace(/(.)\1+/gu, '$1');
}

export function normalizeWord(word: string): string {
  return collapseRepeats(
    word
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '') // Latin accents only; Devanagari signs stay
      .toLowerCase(),
  );
}

export function normalizeText(text: string): NormalizedText {
  const cleaned = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, '') // zero-width characters hide nothing
    .toLowerCase()
    .replace(/./gu, (ch) => CONFUSABLES[ch] ?? ch)
    // Keep letters, combining signs (Devanagari), digits, leet symbols and *; everything else splits words.
    .replace(/[^\p{L}\p{M}\p{N}@$!|+*]+/gu, ' ');

  const tokens = cleaned
    .split(' ')
    .filter(Boolean)
    .map((t) => (/\p{L}/u.test(t) ? t.replace(/[0-9@$!|+]/g, (c) => LEET[c] ?? c) : t));
  const collapsed = tokens.map(collapseRepeats);
  return { tokens, collapsed, squashed: collapsed.join('').replace(/\*/g, '') };
}
