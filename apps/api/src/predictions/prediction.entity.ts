import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { Match } from '../matches/match.entity.js';
import { User } from '../users/user.entity.js';
import type { Bucket } from './buckets.js';

export const PREDICTION_STATUSES = ['pending', 'scored', 'void'] as const;
export type PredictionStatus = (typeof PREDICTION_STATUSES)[number];

/**
 * A fan's guess at the runs in one over. The unique constraint is what turns
 * two simultaneous identical requests into one success and one 409: the run
 * number is part of it, so the same over can be predicted again in the next
 * demo loop.
 */
@Entity({ name: 'predictions' })
@Unique('predictions_user_over_key', ['userId', 'matchId', 'runNumber', 'innings', 'over'])
@Check('predictions_bucket_check', `"bucket" IN ('0-5', '6-10', '11+')`)
@Check('predictions_status_check', `"status" IN ('pending', 'scored', 'void')`)
@Index('predictions_pending_idx', ['matchId', 'runNumber', 'innings', 'over'], { where: `"status" = 'pending'` })
@Index('predictions_leaderboard_idx', ['matchId', 'userId'], { where: `"status" = 'scored'` })
export class Prediction {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'predictions_pkey' })
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'predictions_user_id_fkey' })
  user?: User;

  @Column({ name: 'match_id', type: 'varchar', length: 40 })
  matchId: string;

  @ManyToOne(() => Match, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'match_id', foreignKeyConstraintName: 'predictions_match_id_fkey' })
  match?: Match;

  @Column({ name: 'run_number', type: 'integer' })
  runNumber: number;

  @Column({ type: 'smallint' })
  innings: number;

  /** Zero-based, the same numbering as ball messages (D-004). */
  @Column({ type: 'smallint' })
  over: number;

  @Column({ type: 'varchar', length: 5 })
  bucket: Bucket;

  @Column({ type: 'varchar', length: 10, default: 'pending' })
  status: PredictionStatus;

  /** Set when scored: 10, 3 or 0. */
  @Column({ type: 'smallint', nullable: true })
  points: number | null;

  /** Runs actually scored in the over (extras included), set when scored. */
  @Column({ name: 'over_runs', type: 'smallint', nullable: true })
  overRuns: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'settled_at', type: 'timestamptz', nullable: true })
  settledAt: Date | null;
}
