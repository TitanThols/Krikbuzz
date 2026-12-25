import { once } from 'node:events';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { DEMO_MATCH_ID, SimulatorService } from '../simulator/simulator.service.js';
import type { BallMessage } from './ball-message.js';
import { BallHistoryService } from './ball-history.service.js';
import { BallsQueryDto } from './dto/balls-query.dto.js';
import { SimulateDto } from './dto/simulate.dto.js';
import { type MatchSnapshot, type MatchSummary, MatchesService } from './matches.service.js';

/** Reading the match is public by contract: every GET here carries @Public(). */
@Controller('matches')
export class MatchesController {
  constructor(
    private readonly matches: MatchesService,
    private readonly history: BallHistoryService,
    private readonly simulator: SimulatorService,
  ) {}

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

  /**
   * Contract: `{ "balls": [...] }` with every ball after `since`, in seq order.
   * The body is streamed batch by batch from the stored message strings, so the
   * server never parses or re-serialises balls and memory stays flat (D-009).
   */
  @Public()
  @Get(':id/balls')
  async balls(@Param('id') id: string, @Query() query: BallsQueryDto, @Res() res: Response): Promise<void> {
    if (!(await this.matches.exists(id))) throw new NotFoundException(`Match ${id} not found`);

    res.status(200).type('application/json');
    let first = true;
    const write = async (chunk: string) => {
      // Respect backpressure: wait for a slow client instead of buffering everything.
      if (!res.write(chunk)) await once(res, 'drain');
    };
    try {
      await write('{"balls":[');
      for await (const batch of this.history.after(id, query.since)) {
        await write((first ? '' : ',') + batch.map((b) => b.message).join(','));
        first = false;
      }
      res.end(']}');
    } catch (err) {
      // Headers are already sent: the only honest signal left is a broken response.
      res.destroy(err as Error);
    }
  }

  /**
   * Admin only (401 without a token, 403 for a fan). Never pauses or stops the
   * demo; both actions go through the simulator's single-writer queue (D-008).
   */
  @Roles('admin')
  @Post(':id/simulate')
  @HttpCode(200)
  async simulate(
    @Param('id') id: string,
    @Body() body: SimulateDto,
  ): Promise<{ ball: BallMessage } | { run: number }> {
    if (id !== DEMO_MATCH_ID) throw new NotFoundException(`Match ${id} cannot be simulated`);
    if (body.action === 'new-run') return this.simulator.startNewRun();
    return { ball: await this.simulator.bowlNext() };
  }
}
