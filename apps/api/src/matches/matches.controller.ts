import { Controller, Get, Param } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator.js';
import { type MatchSnapshot, type MatchSummary, MatchesService } from './matches.service.js';

/** Reading the match is public by contract: every GET here carries @Public(). */
@Controller('matches')
export class MatchesController {
  constructor(private readonly matches: MatchesService) {}

  /** Contract: a list of matches that includes id "demo". */
  @Public()
  @Get()
  list(): Promise<MatchSummary[]> {
    return this.matches.list();
  }

  @Public()
  @Get(':id')
  snapshot(@Param('id') id: string): Promise<MatchSnapshot> {
    return this.matches.snapshot(id);
  }
}
