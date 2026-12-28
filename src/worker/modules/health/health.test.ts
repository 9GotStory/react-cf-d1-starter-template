import { healthStatusSchema } from '@shared/schemas/health';
import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app';
import { envWithFailingDatabase } from '../../test/failing-database';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('health API', () => {
  it('returns ok and database connected on GET /api/health', async () => {
    const response = await app.request('/api/health', {}, env);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body).toEqual({
      status: 'ok',
      environment: 'local',
      database: 'connected',
    });
  });

  // The client rejects any response that fails this schema, so the Worker must satisfy it.
  it('sends a response that matches the shared response schema', async () => {
    const health = await app.request('/api/health', {}, env);
    expect(healthStatusSchema.safeParse(await health.json()).success).toBe(true);
  });

  it('returns 503 and logs the cause on GET /api/health when D1 throws', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new Error('D1 unavailable');

    const response = await app.request('/api/health', {}, envWithFailingDatabase(error));
    expect(response.status).toBe(503);

    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe('DATABASE_UNAVAILABLE');
    expect(consoleError).toHaveBeenCalledWith(expect.any(String), error);
  });
});
