import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest, AuthUser } from '../auth.types.js';

/**
 * Injects the authenticated user (set by JwtAuthGuard) into a handler:
 * `handler(@CurrentUser() user: AuthUser)`. Only use it on protected routes.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
