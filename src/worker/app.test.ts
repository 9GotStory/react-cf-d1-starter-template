import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './app';
import { envWithFailingDatabase } from './test/failing-database';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('API behavior shared by every module', () => {
  it('rejects an oversized body with the standard error envelope', async () => {
    const response = await app.request(
      '/api/items',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // Valid apart from its size: the schema ignores unknown fields.
        body: JSON.stringify({ title: 'Small title', padding: 'a'.repeat(100 * 1024) }),
      },
      env,
    );

    expect(response.status).toBe(413);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('returns JSON 404 envelope for unknown /api/* routes', async () => {
    const response = await app.request('/api/does-not-exist', {}, env);
    expect(response.status).toBe(404);

    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('logs unexpected errors without leaking details in the 500 response', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new Error('no such table: items');

    const response = await app.request('/api/items', {}, envWithFailingDatabase(error));
    expect(response.status).toBe(500);

    const text = await response.text();
    expect(text).toContain('INTERNAL_SERVER_ERROR');
    expect(text).not.toContain('no such table');
    expect(consoleError).toHaveBeenCalledWith(expect.any(String), error);
  });
});
