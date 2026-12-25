import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { CreatePredictionDto } from './dto/create-prediction.dto.js';
import { type PredictionView, PredictionsService } from './predictions.service.js';

/** Predictions need a logged-in fan: no @Public(), so the global guard demands a token. */
@Controller('matches')
export class PredictionsController {
  constructor(private readonly predictions: PredictionsService) {}

  @Post(':id/predictions')
  async create(
    @Param('id') matchId: string,
    @Body() dto: CreatePredictionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<{ prediction: PredictionView }> {
    return { prediction: await this.predictions.create(user.id, matchId, dto) };
  }

  @Get(':id/predictions/me')
  async mine(@Param('id') matchId: string, @CurrentUser() user: AuthUser): Promise<{ predictions: PredictionView[] }> {
    return { predictions: await this.predictions.mine(user.id, matchId) };
  }
}
