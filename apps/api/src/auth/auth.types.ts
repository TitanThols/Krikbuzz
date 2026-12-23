import type { Request } from 'express';
import type { User, UserRole } from '../users/user.entity.js';

/** Who is calling, as proven by a verified JWT. Attached to the request by JwtAuthGuard. */
export interface AuthUser {
  id: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

/** What the API ever reveals about a user. Never includes the password hash. */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

/** Response shape for both signup and login (the contract). */
export interface AuthResponse {
  token: string;
  user: PublicUser;
}

/** Claims inside our JWT. `sub` (subject) is the standard claim for the user id. */
export interface JwtPayload {
  sub: string;
  role: UserRole;
}

/** Explicit allow-list mapping: new entity columns stay private unless added here. */
export function toPublicUser(user: User): PublicUser {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}
