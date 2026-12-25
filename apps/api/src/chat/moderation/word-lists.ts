/**
 * Local blocklist: abuse in English, Hindi (Devanagari) and Hinglish (Hindi in
 * Latin letters). Deliberately short and strong: slurs, sexual abuse and the
 * common gaalis. Mild words ("shit", "damn", "saala", "kutta") and violent
 * cricket slang ("killer ball", "murdered the bowling") are allowed.
 *
 * Every entry goes through the same normalisation as the message, so write
 * them plainly. Not listed on purpose, because they are also everyday words:
 * "bc"/"mc" (because / MC), "ass" (as), "dick" (a name), "niggle" (an injury),
 * "fag" (a cigarette), "lode" (mother lode), "mf".
 */

/** Whole words only. */
export const BLOCKED_WORDS = [
  // English
  'fuck', 'fucker', 'fucking', 'fucked', 'fck', 'fuk', 'fuking', 'fvck', 'phuck', 'motherfucker',
  'cunt', 'bitch', 'bitches', 'biatch', 'slut', 'whore', 'bastard', 'asshole', 'arsehole', 'dickhead',
  'wanker', 'twat', 'prick', 'cocksucker', 'retard', 'retarded',
  'nigger', 'niggers', 'nigga', 'niggas', 'faggot', 'chink', 'paki', 'kike', 'spic', 'tranny',
  // Hinglish
  'madarchod', 'maderchod', 'madarchood', 'behenchod', 'bhenchod', 'behanchod', 'benchod', 'bhencho',
  'chutiya', 'chutiye', 'chutia', 'chootiya', 'chut', 'choot', 'bhosdike', 'bhosdiwale', 'bhosda', 'bhosdi',
  'bsdk', 'bkl', 'mkc', 'tmkc', 'gandu', 'gaandu', 'gand', 'gaand', 'harami', 'haramzada', 'haramkhor',
  'randi', 'randwa', 'lauda', 'lavda', 'lawda', 'loda', 'lodu', 'lund', 'bhadwa', 'bhadwe',
  'jhatu', 'jhaatu', 'kutiya', 'chinal', 'raand',
  // Hindi
  'मादरचोद', 'बहनचोद', 'बहनचोद', 'भेनचोद', 'बेहेनचोद', 'चूतिया', 'चुतिया', 'चूत', 'भोसड़ीके', 'भोसडीके',
  'भोसड़ा', 'गांडू', 'गान्डू', 'गांड', 'हरामी', 'हरामज़ादा', 'हरामजादा', 'रंडी', 'लौड़ा', 'लोड़ा', 'लंड',
  'भड़वा', 'भडवा', 'झाटू', 'कुतिया', 'छिनाल',
];

/**
 * Distinctive roots matched anywhere, including across spaced-out letters
 * ("f u c k", "chu tiya"). Only roots no innocent word contains.
 */
export const BLOCKED_ROOTS = [
  'fuck', 'motherf', 'madarchod', 'behenchod', 'bhenchod', 'behanchod', 'chutiya', 'bhosdi', 'nigger',
  'faggot', 'cocksuck',
  'मादरचोद', 'बहनचोद', 'भेनचोद', 'चूतिया', 'चुतिया', 'भोसड',
];

/** Threats against a person (matched as whole-word phrases). */
export const BLOCKED_PHRASES = [
  'kill you', 'kill u', 'kill yourself', 'kys', 'hope you die', 'go die', 'i will kill', 'rape',
  'maar dalunga', 'maar dunga', 'jaan se maar', 'मार डालूंगा', 'मार दूंगा', 'जान से मार',
];
