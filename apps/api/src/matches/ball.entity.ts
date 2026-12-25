import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Match } from './match.entity.js';

/**
 * One stored delivery. The primary key (match_id, seq) is the unique
 * constraint the brief asks for: a second writer trying to store the same seq
 * fails instead of creating a duplicate, and the same index serves
 * "every ball after seq, in order" replay queries.
 */
@Entity({ name: 'balls' })
export class Ball {
  @PrimaryColumn({ name: 'match_id', type: 'varchar', length: 40, primaryKeyConstraintName: 'balls_pkey' })
  matchId: string;

  /** Per-match sequence number: 1, 2, 3, ... across every demo run. */
  @PrimaryColumn({ type: 'integer', primaryKeyConstraintName: 'balls_pkey' })
  seq: number;

  @ManyToOne(() => Match, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'match_id', foreignKeyConstraintName: 'balls_match_id_fkey' })
  match?: Match;

  /** Demo loop this ball belongs to (predictions are per run). */
  @Column({ name: 'run_number', type: 'integer' })
  runNumber: number;

  @Column({ type: 'smallint' })
  innings: number;

  /** Zero-based over, as in ball messages and predictions (D-004). */
  @Column({ type: 'smallint' })
  over: number;

  /** Legal balls in this over after this delivery (wides/no-balls don't count). */
  @Column({ name: 'ball_in_over', type: 'smallint' })
  ballInOver: number;

  @Column({ type: 'boolean' })
  legal: boolean;

  /** Everything this delivery added to the total, extras included. */
  @Column({ name: 'total_runs', type: 'smallint' })
  totalRuns: number;

  @Column({ name: 'is_wicket', type: 'boolean' })
  isWicket: boolean;

  /**
   * The ball message exactly as broadcast (`{"type":"ball","seq":...}`).
   * Serialised once when the ball is created; replay sends these bytes as-is.
   */
  @Column({ type: 'text' })
  message: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
