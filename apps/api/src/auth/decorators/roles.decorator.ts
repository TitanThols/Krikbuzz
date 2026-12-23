import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../../users/user.entity.js';

export const ROLES_KEY = 'auth:roles';

/** Restrict a route to users whose JWT role is one of `roles` (else 403). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
