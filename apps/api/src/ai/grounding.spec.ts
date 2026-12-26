import { checkGrounded } from './grounding.js';

const facts = { numbers: [4, 33, 1], names: ['Dev Raghunath', 'Rehan Tandel', 'Mangrove Monsoons'] };

describe('checkGrounded', () => {
  it.each([
    'FOUR! Dev Raghunath drives Rehan Tandel through the covers.',
    'Raghunath finds the rope, 33 for 1 now.',
    'What a shot from Dev Raghunath, four more for the Mangrove Monsoons!',
    'Lovely timing. The Monsoons move on.',
  ])('accepts "%s"', (text) => {
    expect(checkGrounded(text, facts)).toEqual({ ok: true });
  });

  it.each([
    ['an invented number', 'Raghunath brings up his 50 in style.', /number 50/],
    ['an invented spelled-out number', 'Fifty up for Raghunath!', /Fifty/],
    ['an invented ordinal', 'That is his fifth boundary.', /fifth/],
    ['a real-world player', 'Kohli would have loved that one.', /Kohli/],
    ['an unknown name mid-sentence', 'Dev Raghunath channels Sachin there.', /Sachin/],
    ['a venue', 'The Wankhede crowd erupts.', /Wankhede/],
    ['a decimal not in the facts', 'Run rate climbs to 8.25.', /8\.25/],
  ])('rejects %s', (_, text, reason) => {
    const result = checkGrounded(text, facts);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(reason);
  });

  it('allows a spelled-out number when the facts contain it', () => {
    expect(checkGrounded('SIX! Huge.', { numbers: [6], names: [] }).ok).toBe(true);
    expect(checkGrounded('SIX! Huge.', { numbers: [4], names: [] }).ok).toBe(false);
  });
});
