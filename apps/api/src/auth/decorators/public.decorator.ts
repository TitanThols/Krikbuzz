import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'auth:isPublic';

/**
 * Opt a route (or a whole controller) out of the global JwtAuthGuard.
 * Every route is protected unless it carries this decorator.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
