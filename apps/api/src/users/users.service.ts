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
}
