import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Ball } from '../matches/ball.entity.js';

export const COMMENTARY_SOURCES = ['llm', 'template'] as const;
export type CommentarySource = (typeof COMMENTARY_SOURCES)[number];

/**
 * One commentary line per ball. `source` records whether the model wrote it
 * (or it was reused from an earlier identical ball) or a template did.
 * The same table is the cache: an `llm` row with the same facts hash is reused.
 */
@Entity({ name: 'ball_commentary' })
@Check('ball_commentary_source_check', `"source" IN ('llm', 'template')`)
@Index('ball_commentary_cache_idx', ['factsHash'], { where: `"source" = 'llm'` })
export class BallCommentary {
  @PrimaryColumn({ name: 'match_id', type: 'varchar', length: 40, primaryKeyConstraintName: 'ball_commentary_pkey' })
  matchId: string;

  @PrimaryColumn({ type: 'integer', primaryKeyConstraintName: 'ball_commentary_pkey' })
  seq: number;

  @ManyToOne(() => Ball, { onDelete: 'CASCADE' })
  @JoinColumn([
    { name: 'match_id', referencedColumnName: 'matchId', foreignKeyConstraintName: 'ball_commentary_ball_fkey' },
    { name: 'seq', referencedColumnName: 'seq', foreignKeyConstraintName: 'ball_commentary_ball_fkey' },
  ])
  ball?: Ball;

  /** sha256 of the ball's facts (commentary-facts.ts), hex. */
  @Column({ name: 'facts_hash', type: 'char', length: 64 })
  factsHash: string;

  @Column({ type: 'varchar', length: 300 })
  text: string;

  @Column({ type: 'varchar', length: 10 })
  source: CommentarySource;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
