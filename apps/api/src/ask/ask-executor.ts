import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { BallMessage } from '../matches/ball-message.js';
import { formatOvers, type InningsState, type MatchState, runRate } from '../scoring/index.js';
import { DEMO_TEAMS } from '../simulator/demo-teams.js';
import type { AskQuery } from './ask-query.js';
import { resolvePlayer } from './players.js';

export interface AskResult {
  query: AskQuery;
  /** The answer built from database results: always true, used as is or as the fallback. */
  answer: string;
  /** People and teams the answer may name (for checking a rephrased version). */
  names: string[];
  /** False for refusals and help text: those are never rephrased. */
  grounded: boolean;
}

export const HELP =
  'I can answer questions about this match: the score, the top scorer, the best bowler, a player\u2019s figures, ' +
  'runs in an over, the chase, the last wicket and boundaries. Try \u201cWho is the top scorer?\u201d or ' +
  '\u201cHow many runs came in over 5?\u201d';

const WICKET_WORDS: Record<string, string> = {
  bowled: 'bowled', caught: 'caught', lbw: 'lbw', stumped: 'stumped', hitwicket: 'hit wicket', runout: 'run out',
};

const teamName = (id: string) => DEMO_TEAMS.find((t) => t.id === id)?.name ?? id;
const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

interface MatchRow {
  run: number;
  state: MatchState;
}

/**
 * Runs a typed query (D-044). Every database access is a fixed, parameterised
 * query written here; the model never writes SQL and never supplies numbers.
 * Answers are plain templates filled with the results.
 */
@Injectable()
export class AskExecutor {
  constructor(private readonly db: DataSource) {}

  private async load(matchId: string): Promise<MatchRow> {
    const rows: MatchRow[] = await this.db.query('SELECT run_number AS run, state FROM matches WHERE id = $1', [matchId]);
    if (rows.length === 0) throw new NotFoundException(`Match ${matchId} not found`);
    return rows[0];
  }

  /** Everyone in both squads of this match: what player names are resolved against. */
  async roster(matchId: string): Promise<string[]> {
    const { state } = await this.load(matchId);
    return state.teams.flatMap((t) => t.battingOrder);
  }

  async execute(matchId: string, query: AskQuery): Promise<AskResult> {
    const { run, state } = await this.load(matchId);
    const current = state.innings[state.innings.length - 1];
    const result = (answer: string, names: string[] = [], grounded = true): AskResult => ({ query, answer, names, grounded });

    if (query.type === 'unsupported') return result(HELP, [], false);
    if (!current) return result('The match has not started yet.', [], false);

    switch (query.type) {
      case 'current_score':
        return this.currentScore(state, current, result);
      case 'top_scorer':
        return this.topScorer(state, query.innings, result);
      case 'best_bowler':
        return this.bestBowler(state, query.innings, result);
      case 'player_stats':
        return this.playerStats(state, query.player ?? '', result);
      case 'over_runs':
        return this.overRuns(matchId, run, query.innings ?? current.number, query.over ?? 1, state, result);
      case 'chase_status':
        return this.chase(state, current, result);
      case 'last_wicket':
        return this.lastWicket(matchId, run, result);
      case 'boundaries':
        return this.boundaries(state, current, query.player, result);
    }
  }

  private innings(state: MatchState, which: 1 | 2 | null): InningsState[] {
    return which === null ? state.innings : state.innings.filter((i) => i.number === which);
  }

  private currentScore(state: MatchState, inn: InningsState, result: (a: string, n?: string[]) => AskResult) {
    const line = (i: InningsState) => `${teamName(i.battingTeam)} ${i.runs}/${i.wickets} (${formatOvers(i.legalBalls)} overs)`;
    const teams = state.innings.map((i) => teamName(i.battingTeam));
    if (state.status === 'complete' && state.result) {
      const r = state.result;
      const outcome = r.kind === 'tie' ? 'The match was a tie.' : `${teamName(r.winner)} won by ${plural(r.margin, r.by === 'runs' ? 'run' : 'wicket')}.`;
      return result(`${outcome} ${state.innings.map(line).join(', ')}.`, teams);
    }
    const rate = runRate(inn.runs, inn.legalBalls).toFixed(2);
    let answer = `${teamName(inn.battingTeam)} are ${inn.runs}/${inn.wickets} after ${formatOvers(inn.legalBalls)} overs (run rate ${rate}).`;
    if (inn.target !== null) answer += ` They need ${inn.target - inn.runs} more to reach the target of ${inn.target}.`;
    return result(answer, teams);
  }

  private topScorer(state: MatchState, which: 1 | 2 | null, result: (a: string, n?: string[]) => AskResult) {
    const batters = this.innings(state, which).flatMap((i) => Object.values(i.batters));
    const best = Math.max(0, ...batters.map((b) => b.runs));
    const top = batters.filter((b) => b.runs === best && best > 0);
    if (top.length === 0) return result('Nobody has scored a run yet.');
    const where = which ? ` in innings ${which}` : '';
    const lines = top.map((b) => `${b.id} with ${b.runs} off ${plural(b.balls, 'ball')}`);
    return result(`Top scorer${where}: ${lines.join(' and ')}.`, top.map((b) => b.id));
  }

  private bestBowler(state: MatchState, which: 1 | 2 | null, result: (a: string, n?: string[]) => AskResult) {
    const bowlers = this.innings(state, which).flatMap((i) => Object.values(i.bowlers)).filter((b) => b.legalBalls > 0);
    if (bowlers.length === 0) return result('Nobody has bowled yet.');
    bowlers.sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);
    const b = bowlers[0];
    const where = which ? ` in innings ${which}` : '';
    return result(
      `Best bowler${where}: ${b.id}, ${b.wickets}/${b.runsConceded} from ${formatOvers(b.legalBalls)} overs.`,
      [b.id],
    );
  }

  private playerStats(state: MatchState, typed: string, result: (a: string, n?: string[], g?: boolean) => AskResult) {
    const roster = state.teams.flatMap((t) => t.battingOrder);
    const name = resolvePlayer(typed, roster);
    if (!name) {
      return result(
        `There is no player called \u201c${typed.slice(0, 40)}\u201d in this match, so I can\u2019t give figures for them. ${HELP}`,
        [],
        false,
      );
    }
    const parts: string[] = [];
    for (const inn of state.innings) {
      const bat = inn.batters[name];
      if (bat) {
        const status = bat.dismissal ? WICKET_WORDS[bat.dismissal] ?? 'out' : 'not out';
        parts.push(`batting: ${bat.runs} off ${plural(bat.balls, 'ball')} (${plural(bat.fours, 'four')}, ${plural(bat.sixes, 'six', 'sixes')}), ${status}`);
      }
      const bowl = inn.bowlers[name];
      if (bowl && bowl.legalBalls > 0) {
        parts.push(`bowling: ${bowl.wickets}/${bowl.runsConceded} from ${formatOvers(bowl.legalBalls)} overs`);
      }
    }
    if (parts.length === 0) return result(`${name} has not batted or bowled yet in this match.`, [name]);
    return result(`${name}, ${parts.join('; ')}.`, [name]);
  }

  private async overRuns(
    matchId: string,
    run: number,
    innings: 1 | 2,
    over: number,
    state: MatchState,
    result: (a: string, n?: string[]) => AskResult,
  ) {
    const rows: { runs: number; deliveries: number; wickets: number }[] = await this.db.query(
      `SELECT COALESCE(SUM(total_runs), 0)::int AS runs,
              COUNT(*)::int AS deliveries,
              COUNT(*) FILTER (WHERE is_wicket)::int AS wickets
       FROM balls
       WHERE match_id = $1 AND run_number = $2 AND innings = $3 AND over = $4`,
      [matchId, run, innings, over - 1], // fans count overs from 1; storage from 0 (D-004)
    );
    const { runs, deliveries, wickets } = rows[0];
    if (deliveries === 0) return result(`Over ${over} of innings ${innings} has not been bowled yet.`);
    const team = state.innings.find((i) => i.number === innings);
    const teamText = team ? `${teamName(team.battingTeam)} ` : '';
    return result(
      `Over ${over} of innings ${innings}: ${teamText}scored ${plural(runs, 'run')} for ${plural(wickets, 'wicket')}.`,
      team ? [teamName(team.battingTeam)] : [],
    );
  }

  private chase(state: MatchState, inn: InningsState, result: (a: string, n?: string[]) => AskResult) {
    if (state.status === 'complete') return this.currentScore(state, inn, result);
    if (inn.number === 1 || inn.target === null) {
      return result(
        `The chase has not started: ${teamName(inn.battingTeam)} are batting first, ${inn.runs}/${inn.wickets} after ${formatOvers(inn.legalBalls)} overs.`,
        [teamName(inn.battingTeam)],
      );
    }
    const need = inn.target - inn.runs;
    const ballsLeft = state.config.maxOvers * 6 - inn.legalBalls;
    const required = ballsLeft > 0 ? ((need * 6) / ballsLeft).toFixed(2) : '0';
    return result(
      `${teamName(inn.battingTeam)} need ${need} from ${plural(ballsLeft, 'ball')} (required rate ${required}), target ${inn.target}.`,
      [teamName(inn.battingTeam)],
    );
  }

  private async lastWicket(matchId: string, run: number, result: (a: string, n?: string[]) => AskResult) {
    const rows: { message: string }[] = await this.db.query(
      `SELECT message FROM balls
       WHERE match_id = $1 AND run_number = $2 AND is_wicket
       ORDER BY seq DESC LIMIT 1`,
      [matchId, run],
    );
    if (rows.length === 0) return result('No wicket has fallen yet in this match.');
    const ball = JSON.parse(rows[0].message) as BallMessage;
    const out = ball.wicket!;
    const how = out.kind === 'runout' ? 'run out' : `${WICKET_WORDS[out.kind] ?? 'out'}, bowler ${ball.bowler}`;
    return result(
      `Last wicket: ${out.playerOut}, ${how}, with the score on ${ball.score.runs}/${ball.score.wickets} (${ball.score.overs} overs).`,
      out.kind === 'runout' ? [out.playerOut] : [out.playerOut, ball.bowler],
    );
  }

  private boundaries(state: MatchState, inn: InningsState, typed: string | null, result: (a: string, n?: string[], g?: boolean) => AskResult) {
    if (typed) {
      const name = resolvePlayer(typed, state.teams.flatMap((t) => t.battingOrder));
      if (!name) return result(`There is no player called \u201c${typed.slice(0, 40)}\u201d in this match. ${HELP}`, [], false);
      const bat = state.innings.map((i) => i.batters[name]).find(Boolean);
      if (!bat) return result(`${name} has not batted yet.`, [name]);
      return result(`${name} has hit ${plural(bat.fours, 'four')} and ${plural(bat.sixes, 'six', 'sixes')}.`, [name]);
    }
    const batters = Object.values(inn.batters);
    const fours = batters.reduce((n, b) => n + b.fours, 0);
    const sixes = batters.reduce((n, b) => n + b.sixes, 0);
    const team = teamName(inn.battingTeam);
    return result(`${team} have hit ${plural(fours, 'four')} and ${plural(sixes, 'six', 'sixes')} in innings ${inn.number}.`, [team]);
  }
}
