import { collapseRepeats, normalizeText, normalizeWord } from './normalize.js';
import { BLOCKED_PHRASES, BLOCKED_ROOTS, BLOCKED_WORDS } from './word-lists.js';

export interface LocalVerdict {
  blocked: boolean;
  /** Which rule matched (for logs; never shown to other fans). */
  rule?: 'word' | 'root' | 'phrase';
}

const WORDS = new Set(BLOCKED_WORDS.map(normalizeWord));
const ROOTS = BLOCKED_ROOTS.map(normalizeWord);
const PHRASES = BLOCKED_PHRASES.map((p) => normalizeText(p).collapsed.join(' '));

/** "f*ck" → /^f.{1,3}ck$/: a masked word matches the blocked words it could stand for. */
function wildcardMatches(token: string): boolean {
  if (!token.includes('*') || token.replace(/\*/g, '').length < 2) return false;
  const pattern = new RegExp(`^${collapseRepeats(token).split('*').map(escape).join('.{1,3}')}$`, 'u');
  for (const word of WORDS) if (pattern.test(word)) return true;
  return false;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Fast, free, offline, and good at Hindi and Hinglish, which a general model
 * may miss. Weak at context: it can't tell banter from bullying. That's what
 * the optional OpenAI check adds (ModerationService).
 */
export function moderateLocally(text: string): LocalVerdict {
  const { collapsed, squashed } = normalizeText(text);

  if (collapsed.some((t) => WORDS.has(t) || wildcardMatches(t))) return { blocked: true, rule: 'word' };
  if (ROOTS.some((root) => collapsed.some((t) => t.includes(root)) || squashed.includes(root))) {
    return { blocked: true, rule: 'root' };
  }
  const line = ` ${collapsed.join(' ')} `;
  if (PHRASES.some((p) => line.includes(` ${p} `))) return { blocked: true, rule: 'phrase' };
  return { blocked: false };
}
