import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

/** apps/web/dist, seen from apps/api/dist/web-app.js (or src/ when run by tests). */
export const DEFAULT_WEB_DIST = fileURLToPath(new URL('../../web/dist', import.meta.url));

/**
 * Serves the built React app from NestJS, so the frontend, /api and /ws share
 * one origin and one live link (D-003). Skipped, with a warning, if the web app
 * hasn't been built (e.g. API-only development).
 *
 * - Files under /assets have content hashes in their names: cache for a year.
 * - Any other GET that wants HTML and isn't /api or /ws gets index.html, so
 *   client-side routes survive a page refresh. index.html itself is never cached,
 *   so a deploy is picked up on the next load.
 */
export function serveWebApp(app: NestExpressApplication, dir = DEFAULT_WEB_DIST): boolean {
  const indexHtml = join(dir, 'index.html');
  if (!existsSync(indexHtml)) {
    Logger.warn(`No web build at ${dir}: serving the API only`, 'WebApp');
    return false;
  }

  app.useStaticAssets(dir, {
    index: false, // "/" goes through the fallback below, with no-cache headers
    setHeaders: (res, path) => {
      if (path.includes(`${join(dir, 'assets')}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  });

  app.use((req: Request, res: Response, next: NextFunction) => {
    const isPageRequest = req.method === 'GET' || req.method === 'HEAD';
    const isBackend = req.path === '/api' || req.path.startsWith('/api/') || req.path === '/ws';
    if (!isPageRequest || isBackend || !req.accepts('html')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexHtml);
  });
  return true;
}
