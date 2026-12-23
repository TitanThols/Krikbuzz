import { randomUUID } from 'node:crypto';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isUniqueViolation } from '../common/postgres-errors.js';
import type { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import {
  type AuthResponse,
  type AuthUser,
  type JwtPayload,
  type PublicUser,
  toPublicUser,
} from './auth.types.js';
import type { LoginDto } from './dto/login.dto.js';
import type { SignupDto } from './dto/signup.dto.js';
import { hashPassword, verifyPassword } from './password.js';

/** Same message and status for "no such email" and "wrong password". */
const INVALID_CREDENTIALS = 'Invalid email or password';

@Injectable()
export class AuthService {
  /**
   * A real argon2 hash of a random value, with our production parameters. When
   * the email is unknown we still verify against it, so both failure paths cost
   * the same time and response timing can't reveal which emails are registered.
   */
  private readonly dummyHash: Promise<string> = hashPassword(randomUUID());

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.users.findByEmailWithPasswordHash(dto.email);
    const storedHash = user?.passwordHash ?? (await this.dummyHash);
    const passwordMatches = await verifyPassword(storedHash, dto.password);

    if (!user || !passwordMatches) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    return this.issueToken(user);
  }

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

  /** The caller's current profile. 401 if the account behind a valid token no longer exists. */
  async me(caller: AuthUser): Promise<PublicUser> {
    const user = await this.users.findById(caller.id);
    if (!user) throw new UnauthorizedException('Invalid or expired token');
    return toPublicUser(user);
  }

  private async issueToken(user: User): Promise<AuthResponse> {
    const payload: JwtPayload = { sub: user.id, role: user.role };
    return { token: await this.jwt.signAsync(payload), user: toPublicUser(user) };
  }
}
