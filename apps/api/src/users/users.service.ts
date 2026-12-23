import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, type UserRole } from './user.entity.js';

export interface NewUser {
  email: string;
  name: string;
  passwordHash: string;
  role: UserRole;
}

/** The only place that reads or writes the users table. */
@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  /** Throws a unique violation on 'users_email_key' if the email is taken. */
  async create(data: NewUser): Promise<User> {
    return this.users.save(this.users.create(data));
  }

  findById(id: string): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  /**
   * The one query that loads the password hash (excluded by default via
   * `select: false`). Only login should call this.
   */
  findByEmailWithPasswordHash(email: string): Promise<User | null> {
    return this.users.findOne({
      where: { email },
      select: { id: true, email: true, name: true, role: true, passwordHash: true },
    });
  }
}
