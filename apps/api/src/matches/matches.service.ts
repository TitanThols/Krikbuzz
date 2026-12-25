import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { formatOvers, type MatchResult, type MatchState, type MatchStatus } from '../scoring/index.js';
import { DEMO_TEAMS } from '../simulator/demo-teams.js';
import { Match } from './match.entity.js';

export interface TeamSummary {
  id: string;
  name: string;
  shortName: string;
}

export interface InningsSummary {
  number: 1 | 2;
  battingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  target: number | null;
}

/** One entry of GET /api/matches. */
export interface MatchSummary {
  id: string;
  name: string;
  /** The demo match is always live: it loops forever. */
  status: 'live';
  /** Where the current run is: in progress, at the innings break, or just finished. */
  phase: MatchStatus;
  run: number;
  lastSeq: number;
  /** Batting-first order for the current run. */
  teams: [TeamSummary, TeamSummary];
  innings: InningsSummary[];
  result: MatchResult | null;
}

/** GET /api/matches/:id: the summary plus the full scorecard state (D-009 snapshot). */
export interface MatchSnapshot extends MatchSummary {
  state: MatchState;
}

@Injectable()
export class MatchesService {
  constructor(@InjectRepository(Match) private readonly matches: Repository<Match>) {}

  async list(): Promise<MatchSummary[]> {
    const rows = await this.matches.find({ order: { id: 'ASC' } });
    return rows.map(toSummary);
  }

  async snapshot(id: string): Promise<MatchSnapshot> {
    const row = await this.matches.findOneBy({ id });
    if (!row) throw new NotFoundException(`Match ${id} not found`);
    return { ...toSummary(row), state: row.state };
  }

  async exists(id: string): Promise<boolean> {
    return this.matches.existsBy({ id });
  }

  /** Highest stored seq for a match, or null if the match doesn't exist. */
  async lastSeq(id: string): Promise<number | null> {
    const row = await this.matches.findOne({ select: { lastSeq: true }, where: { id } });
    return row ? row.lastSeq : null;
  }
}

function toSummary(row: Match): MatchSummary {
  const { state } = row;
  return {
    id: row.id,
    name: row.name,
    status: 'live',
    phase: state.status,
    run: row.runNumber,
    lastSeq: row.lastSeq,
    teams: [teamSummary(state.teams[0].id), teamSummary(state.teams[1].id)],
    innings: state.innings.map((inn) => ({
      number: inn.number,
      battingTeam: inn.battingTeam,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: formatOvers(inn.legalBalls),
      target: inn.target,
    })),
    result: state.result,
  };
}

function teamSummary(id: string): TeamSummary {
  const team = DEMO_TEAMS.find((t) => t.id === id);
  return { id, name: team?.name ?? id, shortName: team?.shortName ?? id };
}
