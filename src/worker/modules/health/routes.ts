import { Hono } from 'hono';
import type { AppEnv } from '../../lib/app-env';
import { checkDatabaseHealth } from './repository';

export const healthRoutes = new Hono<AppEnv>().get('/', async (c) => {
  const databaseOk = await checkDatabaseHealth(c.env.DB);
  if (!databaseOk) {
    return c.json(
      {
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message: 'Database health check failed',
        },
      },
      503,
    );
  }

  return c.json({
    status: 'ok' as const,
    environment: c.env.APP_ENV,
    database: 'connected' as const,
  });
});
