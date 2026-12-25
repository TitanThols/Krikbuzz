import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { MatchState } from '../scoring/index.js';

/**
 * One row per match. For the demo match this row is also the simulator's
 * checkpoint: it is updated in the same transaction as every inserted ball, so
 * after a restart the simulator continues exactly where it stopped (D-010).
 */
@Entity({ name: 'matches' })
export class Match {
  /** Human-readable id: the demo match is "demo" (contract). */
  @PrimaryColumn({ type: 'varchar', length: 40, primaryKeyConstraintName: 'matches_pkey' })
  id: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  /** Demo loop number, starting at 1. Each loop is a separate match run. */
  @Column({ name: 'run_number', type: 'integer' })
  runNumber: number;

  /** Seed the current run's deliveries are generated from. */
  @Column({ type: 'integer' })
  seed: number;

  /** Index of the next delivery to bowl in the current run's script. */
  @Column({ name: 'next_delivery', type: 'integer' })
  nextDelivery: number;

  /** Highest seq stored for this match. Belongs to the match: never resets between runs. */
  @Column({ name: 'last_seq', type: 'integer' })
  lastSeq: number;

  /** Scoring-engine state after the last ball: the scorecard snapshot. */
  @Column({ type: 'jsonb' })
  state: MatchState;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
