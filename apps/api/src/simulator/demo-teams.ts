import type { TeamSetup } from '../scoring/index.js';

/**
 * Fictional teams and players for the demo match. Player names double as
 * player ids in the scoring engine, so ball messages read naturally.
 */
export interface DemoTeam extends TeamSetup {
  name: string;
  shortName: string;
}

export const DEMO_TEAMS: readonly [DemoTeam, DemoTeam] = [
  {
    id: 'MRM',
    name: 'Mangrove Monsoons',
    shortName: 'MRM',
    battingOrder: [
      'Ishaan Varkey',
      'Tobias Lorne',
      'Dev Raghunath',
      'Kieran Ashdown',
      'Samar Pillay',
      'Felix Ombeke',
      'Arjun Thekkady',
      'Rory Castellan',
      'Nikhil Banerji',
      'Owen Halloway',
      'Zubin Kerkar',
    ],
  },
  {
    id: 'DSD',
    name: 'Deccan Sandpipers',
    shortName: 'DSD',
    battingOrder: [
      'Yash Kollur',
      'Marcus Feld',
      'Pranav Sethuram',
      'Elliot Brandvold',
      'Kabir Anchan',
      'Theo Marchetti',
      'Rehan Tandel',
      'Callum Wexford',
      'Aditya Mulgund',
      'Jonah Pikeworth',
      'Vikram Daruwala',
    ],
  },
];

/** Bowlers come from the last six in each batting order (6 × 4 overs covers 20). */
export const BOWLERS_PER_SIDE = 6;
