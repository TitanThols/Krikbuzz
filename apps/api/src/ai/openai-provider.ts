import type { LlmProvider, LlmRequest } from './llm-provider.js';

/** OpenAI Responses API (raw HTTP; no SDK dependency). */
export const OPENAI_RESPONSES_URL = 'https://api.openai.com/v1/responses';

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

interface ResponsesBody {
  status?: string;
  incomplete_details?: { reason?: string } | null;
  output?: { type?: string; content?: { type?: string; text?: string; refusal?: string }[] }[];
}

/**
 * Request shape from OpenAI's Responses API reference (checked 26 Dec 2026):
 * `instructions` + `input`, `max_output_tokens`, `reasoning.effort`, and
 * `text.format` `{type: "json_schema", name, schema, strict}` for JSON.
 * The text is in `output[]` message items, `content[]` of type `output_text`
 * (`output_text` at the top level is an SDK convenience, not raw JSON).
 */
export class OpenAiProvider implements LlmProvider {
  readonly name: string;

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly defaultTimeoutMs: number,
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.name = `openai:${model}`;
  }

  async generate(request: LlmRequest): Promise<string> {
    const body: Record<string, unknown> = {
      model: this.model,
      instructions: request.instructions,
      input: request.input,
      max_output_tokens: Math.max(16, request.maxOutputTokens),
      // Short, factual text: no reasoning tokens to pay for or wait on.
      reasoning: { effort: 'none' },
      // Fans' questions are not kept on OpenAI's side for later retrieval.
      store: false,
    };
    if (request.jsonSchema) {
      body.text = { format: { type: 'json_schema', strict: true, ...request.jsonSchema } };
    }

    const res = await this.fetchImpl(OPENAI_RESPONSES_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(request.timeoutMs ?? this.defaultTimeoutMs),
    });
    if (!res.ok) throw new Error(`OpenAI responded HTTP ${res.status}`);

    const json = (await res.json()) as ResponsesBody;
    if (json.status !== 'completed') {
      throw new Error(`OpenAI response ${json.status ?? 'unknown'} (${json.incomplete_details?.reason ?? 'no reason'})`);
    }
    const parts = (json.output ?? [])
      .filter((item) => item.type === 'message')
      .flatMap((item) => item.content ?? []);
    if (parts.some((p) => p.type === 'refusal')) throw new Error('OpenAI refused the request');
    const text = parts
      .filter((p) => p.type === 'output_text' && typeof p.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();
    if (!text) throw new Error('OpenAI returned no text');
    return text;
  }
}
