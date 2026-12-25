import type { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation.js';
import { ModerationService } from './moderation.service.js';
import { OPENAI_MODERATION_MODEL, OPENAI_MODERATION_URL } from './openai-moderator.js';

const config = (key: string, timeout = 200) =>
  ({
    get: (name: string) => (name === 'OPENAI_API_KEY' ? key : timeout),
  }) as unknown as ConfigService<EnvironmentVariables, true>;

const reply = (categories: Record<string, boolean>, status = 200) =>
  new Response(JSON.stringify({ results: [{ flagged: Object.values(categories).some(Boolean), categories }] }), {
    status,
  });

describe('ModerationService', () => {
  it('without a key: local only, and never calls the network', async () => {
    const fetchImpl = vi.fn();
    const service = new ModerationService(config(''), fetchImpl);
    expect(service.usesOpenAi).toBe(false);
    expect(await service.moderate('what a killer ball')).toEqual({ allowed: true, source: 'local' });
    expect(await service.moderate('fuck off')).toEqual({ allowed: false, source: 'local' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('blocks locally first, without spending a request', async () => {
    const fetchImpl = vi.fn();
    const service = new ModerationService(config('sk-test'), fetchImpl);
    expect(await service.moderate('madarchod')).toEqual({ allowed: false, source: 'local' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('asks OpenAI about messages the list allows, with the documented request', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply({ harassment: false, violence: false }));
    const service = new ModerationService(config('sk-test'), fetchImpl);
    expect(await service.moderate('nice shot')).toEqual({ allowed: true, source: 'openai' });

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(OPENAI_MODERATION_URL);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    expect(JSON.parse(init.body as string)).toEqual({ model: OPENAI_MODERATION_MODEL, input: 'nice shot' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('blocks what OpenAI flags as harassment or hate', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply({ harassment: true }));
    const service = new ModerationService(config('sk-test'), fetchImpl);
    expect(await service.moderate('you are worthless, quit the game')).toEqual({ allowed: false, source: 'openai' });
  });

  it('ignores a plain "violence" flag: cricket talk is full of it', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply({ violence: true, harassment: false }));
    const service = new ModerationService(config('sk-test'), fetchImpl);
    expect(await service.moderate('what a killer ball')).toEqual({ allowed: true, source: 'openai' });
  });

  it.each([
    ['a timeout', () => new Promise<Response>((_, reject) => setTimeout(() => reject(new DOMException('timeout', 'TimeoutError')), 10))],
    ['a network error', () => Promise.reject(new TypeError('fetch failed'))],
    ['HTTP 429', () => Promise.resolve(new Response('{}', { status: 429 }))],
    ['HTTP 500', () => Promise.resolve(new Response('oops', { status: 500 }))],
    ['an unexpected body', () => Promise.resolve(new Response('{"nope":1}', { status: 200 }))],
  ])('falls back to the local result on %s', async (_, impl) => {
    const service = new ModerationService(config('sk-test'), vi.fn(impl));
    expect(await service.moderate('good bowling')).toEqual({ allowed: true, source: 'local-fallback' });
  });

  it('really aborts a slow OpenAI call at the timeout', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
    );
    const service = new ModerationService(config('sk-test', 100), fetchImpl);
    const started = Date.now();
    expect(await service.moderate('good bowling')).toEqual({ allowed: true, source: 'local-fallback' });
    const took = Date.now() - started;
    expect(took).toBeGreaterThanOrEqual(90);
    expect(took).toBeLessThan(1000);
  });
});
