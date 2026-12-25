import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Match } from '../matches/match.entity.js';
import { User } from '../users/user.entity.js';

/** Max characters in one chat message, after whitespace is tidied. */
export const CHAT_MAX_LENGTH = 280;

/** A fan chat message that passed moderation. Blocked messages are never stored. */
@Entity({ name: 'chat_messages' })
@Index('chat_messages_match_created_idx', ['matchId', 'createdAt'])
export class ChatMessage {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'chat_messages_pkey' })
  id: string;

  @Column({ name: 'match_id', type: 'varchar', length: 40 })
  matchId: string;

  @ManyToOne(() => Match, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'match_id', foreignKeyConstraintName: 'chat_messages_match_id_fkey' })
  match?: Match;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'chat_messages_user_id_fkey' })
  user?: User;

  @Column({ type: 'varchar', length: CHAT_MAX_LENGTH })
  text: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
