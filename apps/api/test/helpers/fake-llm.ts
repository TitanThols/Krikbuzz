import type { LlmProvider, LlmRequest } from '../../src/ai/llm-provider.js';

/** A scriptable stand-in for the model: tests decide what it says, and how slowly. */
export class FakeLlm implements LlmProvider {
  readonly name = 'fake';
  readonly calls: LlmRequest[] = [];
  respond: (request: LlmRequest) => Promise<string> = async () => 'Lovely cricket.';

  generate(request: LlmRequest): Promise<string> {
    this.calls.push(request);
    return this.respond(request);
  }

  /** Never answers; rejects when the caller's timeout passes, like a real hung request. */
  hang(): void {
    this.respond = (request) =>
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), request.timeoutMs ?? 300));
  }

  reset(): void {
    this.calls.length = 0;
    this.respond = async () => 'Lovely cricket.';
  }
}
