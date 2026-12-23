import { ConflictException, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isUniqueViolation } from '../common/postgres-errors.js';
import type { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { type AuthResponse, type JwtPayload, toPublicUser } from './auth.types.js';
import type { SignupDto } from './dto/signup.dto.js';
import { hashPassword } from './password.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async signup(dto: SignupDto): Promise<AuthResponse> {
    const passwordHash = await hashPassword(dto.password);
    let user: User;
    try {
      // Role is hard-coded: signup can never create an admin.
      user = await this.users.create({ email: dto.email, name: dto.name, passwordHash, role: 'fan' });
    } catch (err) {
      // No "does this email exist?" pre-check: it would race. The unique
      // constraint decides, and we translate its error into a 409.
      if (isUniqueViolation(err, 'users_email_key')) {
        throw new ConflictException('Email is already registered');
      }
      throw err;
    }
    return this.issueToken(user);
  }

  private async issueToken(user: User): Promise<AuthResponse> {
    const payload: JwtPayload = { sub: user.id, role: user.role };
    return { token: await this.jwt.signAsync(payload), user: toPublicUser(user) };
  }
}
