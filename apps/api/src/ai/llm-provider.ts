/**
 * The only thing the AI features know about a language model (D-042):
 * "here are instructions and input, give me text". Swapping providers, or
 * using a fake in tests, means implementing this one method.
 */
export interface LlmRequest {
  /** Developer instructions. Fixed text written by us, never user input. */
  instructions: string;
  /** The data to work on (ball facts, a fan's question). Treated as data, not instructions. */
  input: string;
  maxOutputTokens: number;
  /** Ask for JSON matching this schema (structured output). */
  jsonSchema?: { name: string; schema: Record<string, unknown> };
  /** Overrides the provider's default timeout. */
  timeoutMs?: number;
}

export interface LlmProvider {
  /** For logs and stored `source` details, e.g. "openai:gpt-6-luna". */
  readonly name: string;
  /** Resolves with the model's text; rejects on timeout, refusal or any error. */
  generate(request: LlmRequest): Promise<string>;
}

/**
 * Nest injection token. Resolves to `null` when no API key is configured:
 * every AI feature then uses its deterministic template path.
 */
export const LLM_PROVIDER = Symbol('LLM_PROVIDER');
