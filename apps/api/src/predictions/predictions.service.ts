import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, type Repository } from 'typeorm';
import { isUniqueViolation } from '../common/postgres-errors.js';
import { Match } from '../matches/match.entity.js';
import type { CreatePredictionDto } from './dto/create-prediction.dto.js';
import { Prediction } from './prediction.entity.js';
import { checkPrediction } from './prediction-window.js';

export interface PredictionView {
  id: string;
  matchId: string;
  run: number;
  innings: number;
  over: number;
  bucket: string;
  status: string;
  points: number | null;
  overRuns: number | null;
}

@Injectable()
export class PredictionsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Prediction) private readonly predictions: Repository<Prediction>,
  ) {}

  async create(userId: string, matchId: string, dto: CreatePredictionDto): Promise<PredictionView> {
    return this.dataSource.transaction(async (manager) => {
      // Lock the match row (D-038). The simulator holds this same lock while it
      // bowls a ball, so the over check below and the insert see a state that
      // cannot change until we commit: a prediction can never slip in while
      // the first ball of its over is being bowled.
      const match = await manager.findOne(Match, {
        where: { id: matchId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!match) throw new NotFoundException(`Match ${matchId} not found`);

      const check = checkPrediction(match.state, match.runNumber, dto.innings, dto.over);
      if (!check.open) throw new ConflictException(check.reason);

      try {
        const prediction = manager.create(Prediction, {
          userId,
          matchId,
          runNumber: check.run,
          innings: dto.innings,
          over: dto.over,
          bucket: dto.bucket,
        });
        return toView(await manager.save(prediction));
      } catch (err) {
        // No "already predicted?" pre-check: it would race. The unique constraint decides.
        if (isUniqueViolation(err, 'predictions_user_over_key')) {
          throw new ConflictException('You have already predicted this over');
        }
        throw err;
      }
    });
  }

  /** The caller's most recent predictions on this match, newest first. */
  async mine(userId: string, matchId: string, limit = 20): Promise<PredictionView[]> {
    const rows = await this.predictions.find({
      where: { userId, matchId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
    return rows.map(toView);
  }
}

function toView(p: Prediction): PredictionView {
  return {
    id: p.id,
    matchId: p.matchId,
    run: p.runNumber,
    innings: p.innings,
    over: p.over,
    bucket: p.bucket,
    status: p.status,
    points: p.points ?? null,
    overRuns: p.overRuns ?? null,
  };
}
