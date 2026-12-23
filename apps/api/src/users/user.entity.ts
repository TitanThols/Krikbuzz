import { Check, Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

export const USER_ROLES = ['fan', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/**
 * Constraint names are explicit so the hand-written migration and the entity
 * agree exactly (the CI drift check compares them).
 */
@Entity({ name: 'users' })
@Unique('users_email_key', ['email'])
@Check('users_role_check', `"role" IN ('fan', 'admin')`)
export class User {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'users_pkey' })
  id: string;

  /**
   * Stored trimmed and lowercased by the auth service. The unique constraint,
   * not a "does it exist?" query, is what really prevents duplicates: two
   * concurrent signups can both pass a check, but only one INSERT can win.
   */
  @Column({ type: 'varchar', length: 254 })
  email: string;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  /** select: false keeps the hash out of every query unless explicitly requested. */
  @Column({ name: 'password_hash', type: 'text', select: false })
  passwordHash: string;

  @Column({ type: 'varchar', length: 10, default: 'fan' })
  role: UserRole;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
