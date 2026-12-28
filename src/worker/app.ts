import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import type { AppEnv } from './lib/app-env';
import { healthRoutes } from './modules/health/routes';
import { itemsRoutes } from './modules/items/routes';

const MAX_BODY_BYTES = 64 * 1024;

const baseApp = new Hono<AppEnv>();

baseApp.use('/api/*', secureHeaders());
baseApp.use(
  '/api/*',
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (c) =>
      c.json(
        {
          error: {
            code: 'PAYLOAD_TOO_LARGE',
            message: `Request body must not exceed ${MAX_BODY_BYTES} bytes`,
          },
        },
        413,
      ),
  }),
);

baseApp.onError((err, c) => {
  if (err instanceof HTTPException) {
    return c.json(
      {
        error: {
          code: err.status === 400 ? 'BAD_REQUEST' : 'HTTP_ERROR',
          message: err.message || 'Request failed',
        },
      },
      err.status,
    );
  }

  console.error(`Unhandled error on ${c.req.method} ${c.req.path}`, err);

  return c.json(
    {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
    },
    500,
  );
});

// Mount each module here. Keep the calls chained so the client can infer the route types.
const apiRoutes = new Hono<AppEnv>().route('/health', healthRoutes).route('/items', itemsRoutes);

const app = baseApp.route('/api', apiRoutes);

app.notFound((c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json(
      {
        error: {
          code: 'NOT_FOUND',
          message: `Route ${c.req.method} ${c.req.path} not found`,
        },
      },
      404,
    );
  }

  return c.text('Not Found', 404);
});

export type AppType = typeof app;
export { app };
