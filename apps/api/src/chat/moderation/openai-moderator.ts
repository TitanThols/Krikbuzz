/**
 * OpenAI's moderation endpoint (free to use, per OpenAI's moderation guide,
 * checked 25 Dec 2026; free-tier limits 250 requests/min, 5,000/day).
 * https://developers.openai.com/api/docs/guides/moderation
 */
export const OPENAI_MODERATION_URL = 'https://api.openai.com/v1/moderations';
export const OPENAI_MODERATION_MODEL = 'omni-moderation-latest';

/**
 * Categories that block a chat message. `violence` and `violence/graphic` are
 * left out on purpose: cricket talk is full of them ("killer ball", "he
 * destroyed the attack"). Threats against people are `harassment/threatening`.
 */
export const BLOCKING_CATEGORIES = [
  'harassment',
  'harassment/threatening',
  'hate',
  'hate/threatening',
  'sexual',
  'sexual/minors',
  'self-harm',
  'self-harm/intent',
  'self-harm/instructions',
  'illicit',
  'illicit/violent',
] as const;

export interface RemoteVerdict {
  blocked: boolean;
  /** Blocking categories OpenAI flagged. */
  categories: string[];
}

interface ModerationResponse {
  results?: { flagged?: boolean; categories?: Record<string, boolean> }[];
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export class OpenAiModerator {
  constructor(
    private readonly apiKey: string,
    private readonly timeoutMs: number,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  /** Throws on timeout, network error, non-2xx or an unexpected body: the caller falls back. */
  async check(text: string): Promise<RemoteVerdict> {
    const res = await this.fetchImpl(OPENAI_MODERATION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: OPENAI_MODERATION_MODEL, input: text }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`OpenAI moderation returned HTTP ${res.status}`);
    const body = (await res.json()) as ModerationResponse;
    const result = body.results?.[0];
    if (!result?.categories) throw new Error('OpenAI moderation returned no result');
    const categories = BLOCKING_CATEGORIES.filter((c) => result.categories?.[c] === true);
    return { blocked: categories.length > 0, categories };
  }
}
