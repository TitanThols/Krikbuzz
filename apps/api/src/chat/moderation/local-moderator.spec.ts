import { moderateLocally } from './local-moderator.js';

const blocked = (text: string) => moderateLocally(text).blocked;

describe('local moderation', () => {
  describe('lets cricket talk through', () => {
    it.each([
      'what a killer ball',
      'What a KILLER ball!!',
      'he murdered the bowling, absolute carnage',
      'smashed it out of the ground 💥',
      'that was a niggle in his hamstring',
      'class shot, pass the ball around, assist from the keeper',
      'grandiose innings from Scunthorpe’s finest',
      'shit, dropped again', // mild swearing is allowed
      'I think 6-10 runs this over, 100 up soon',
      'bhai kya shot hai! shabash',
      'saala kya ball dala',
      'क्या शॉट है भाई',
      'वाह! शानदार छक्का',
      'bc he hit it so hard', // "bc" = because: deliberately not listed
      'Dick Advocaat was watching',
      'struck the mother lode of runs',
      'having a fag at tea break',
      'the bowler is a beast',
    ])('%s', (text) => {
      expect(blocked(text)).toBe(false);
    });
  });

  describe('blocks English abuse and its disguises', () => {
    it.each([
      'fuck you',
      'FUUUUCK this umpire',
      'f*ck off',
      'f.u.c.k',
      'f u c k you',
      'fvck',
      'fu ck you',
      'you b1tch',
      '@sshole',
      'a$$hole',
      'motherf***er',
      'ƒuck', // accented
      'fսck', // Armenian look-alike u
      'you are a c*nt',
      'go kill yourself',
      'kys',
      'I will kill you',
    ])('%s', (text) => {
      expect(blocked(text)).toBe(true);
    });
  });

  describe('blocks Hindi and Hinglish abuse', () => {
    it.each([
      'madarchod',
      'm@d@rch0d umpire',
      'bhenchod kya kar raha hai',
      'BEHEN CHOD',
      'chutiya hai kya',
      'ch.u.t.i.y.a',
      'abe bsdk',
      'gandu batsman',
      'teri maa ki chut',
      'मादरचोद',
      'तू चूतिया है',
      'भोसड़ीके',
      'जान से मार दूंगा',
      'maar dalunga tujhe',
    ])('%s', (text) => {
      expect(blocked(text)).toBe(true);
    });
  });

  it('says which rule matched', () => {
    expect(moderateLocally('fuck').rule).toBe('word');
    expect(moderateLocally('f u c k').rule).toBe('root');
    expect(moderateLocally('kill yourself').rule).toBe('phrase');
  });
});
