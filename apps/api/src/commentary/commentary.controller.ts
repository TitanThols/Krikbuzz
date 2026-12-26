import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator.js';
import { MatchesService } from '../matches/matches.service.js';
import { type CommentaryMessage, CommentaryService } from './commentary.service.js';

@Controller('matches')
export class CommentaryController {
  constructor(
    private readonly commentary: CommentaryService,
    private readonly matches: MatchesService,
  ) {}

  /** The last 30 lines, oldest first. Live lines arrive over the WebSocket. */
  @Public()
  @Get(':id/commentary')
  async recent(@Param('id') matchId: string): Promise<{ commentary: CommentaryMessage[] }> {
    if (!(await this.matches.exists(matchId))) throw new NotFoundException(`Match ${matchId} not found`);
    return { commentary: await this.commentary.recent(matchId) };
  }
}
