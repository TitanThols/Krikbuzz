import { OPENAI_RESPONSES_URL, OpenAiProvider } from './openai-provider.js';

const completed = (output: unknown[]) =>
  new Response(JSON.stringify({ status: 'completed', output }), { status: 200 });
const message = (...content: unknown[]) => ({ type: 'message', role: 'assistant', content });

describe('OpenAiProvider (Responses API)', () => {
  it('sends the documented request and reads output_text parts', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      completed([{ type: 'reasoning', summary: [] }, message({ type: 'output_text', text: 'Cracking ' }, { type: 'output_text', text: 'shot.' })]),
    );
    const provider = new OpenAiProvider('sk-test', 'gpt-6-luna', 3000, fetchImpl);
    expect(provider.name).toBe('openai:gpt-6-luna');
    await expect(provider.generate({ instructions: 'Be brief.', input: '{"runs":4}', maxOutputTokens: 60 })).resolves.toBe(
      'Cracking shot.',
    );

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(OPENAI_RESPONSES_URL);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body as string)).toEqual({
      model: 'gpt-6-luna',
      instructions: 'Be brief.',
      input: '{"runs":4}',
      max_output_tokens: 60,
      reasoning: { effort: 'none' },
      store: false,
    });
  });

  it('asks for strict JSON schema output when given a schema', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(completed([message({ type: 'output_text', text: '{"type":"current_score"}' })]));
    const provider = new OpenAiProvider('sk-test', 'gpt-6-luna', 3000, fetchImpl);
    const schema = { type: 'object', properties: {}, additionalProperties: false };
    await provider.generate({ instructions: 'x', input: 'y', maxOutputTokens: 80, jsonSchema: { name: 'ask_query', schema } });
    const body = JSON.parse((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(body.text).toEqual({ format: { type: 'json_schema', strict: true, name: 'ask_query', schema } });
  });

  it.each([
    ['HTTP errors', new Response('{}', { status: 429 }), /HTTP 429/],
    ['incomplete responses', new Response(JSON.stringify({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } })), /incomplete \(max_output_tokens\)/],
    ['refusals', completed([message({ type: 'refusal', refusal: 'no' })]), /refused/],
    ['empty output', completed([]), /no text/],
  ])('rejects %s', async (_, response, error) => {
    const provider = new OpenAiProvider('sk-test', 'gpt-6-luna', 3000, vi.fn().mockResolvedValue(response));
    await expect(provider.generate({ instructions: 'x', input: 'y', maxOutputTokens: 20 })).rejects.toThrow(error);
  });

  it('aborts at the timeout', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
    );
    const provider = new OpenAiProvider('sk-test', 'gpt-6-luna', 5000, fetchImpl);
    const started = Date.now();
    await expect(provider.generate({ instructions: 'x', input: 'y', maxOutputTokens: 20, timeoutMs: 100 })).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
