import { parseConnectionParams } from './connection-params.js';

describe('parseConnectionParams', () => {
  it('reads matchId and since', () => {
    expect(parseConnectionParams('/ws?matchId=demo&since=42')).toEqual({ ok: true, matchId: 'demo', since: 42 });
  });

  it('accepts since=0 (replay everything)', () => {
    expect(parseConnectionParams('/ws?matchId=demo&since=0')).toEqual({ ok: true, matchId: 'demo', since: 0 });
  });

  it('treats a missing since as live-only (null)', () => {
    expect(parseConnectionParams('/ws?matchId=demo')).toEqual({ ok: true, matchId: 'demo', since: null });
  });

  it.each([['/ws'], ['/ws?since=3'], ['/ws?matchId='], [undefined]])('requires matchId (%s)', (url) => {
    expect(parseConnectionParams(url)).toEqual({ ok: false, error: 'matchId is required' });
  });

  it.each(['-1', '1.5', 'abc', '', '1e3', ' 7', '99999999999'])('rejects since=%j', (since) => {
    expect(parseConnectionParams(`/ws?matchId=demo&since=${since}`)).toEqual({
      ok: false,
      error: 'since must be a non-negative integer',
    });
  });
});
