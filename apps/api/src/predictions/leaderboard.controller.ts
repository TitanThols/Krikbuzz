import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator.js';
import { MatchesService } from '../matches/matches.service.js';
import { type LeaderboardEntry, LeaderboardService } from './leaderboard.service.js';

@Controller('matches')
export class LeaderboardController {
  constructor(
    private readonly leaderboard: LeaderboardService,
    private readonly matches: MatchesService,
  ) {}

  @Public()
  @Get(':id/leaderboard')
  async get(@Param('id') matchId: string): Promise<{ matchId: string; leaderboard: LeaderboardEntry[] }> {
    if (!(await this.matches.exists(matchId))) throw new NotFoundException(`Match ${matchId} not found`);
    return { matchId, leaderboard: await this.leaderboard.top(matchId) };
  }
}
