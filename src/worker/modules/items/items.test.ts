import { createItemResponseSchema, listItemsResponseSchema } from '@shared/schemas/items';
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { app } from '../../app';

describe('items API', () => {
  it('creates and lists items persisted in D1', async () => {
    const createResponse = await app.request(
      '/api/items',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'First D1 item' }),
      },
      env,
    );

    expect(createResponse.status).toBe(201);
    const createdBody = (await createResponse.json()) as {
      item: { id: number; title: string; createdAt: string };
    };
    expect(createdBody.item.title).toBe('First D1 item');

    const listResponse = await app.request('/api/items', {}, env);
    expect(listResponse.status).toBe(200);
    const listBody = (await listResponse.json()) as {
      items: Array<{ id: number; title: string }>;
    };
    expect(listBody.items.some((item) => item.title === 'First D1 item')).toBe(true);
  });

  // The client rejects any response that fails these schemas, so the Worker must satisfy them.
  it('sends success responses that match the shared response schemas', async () => {
    const created = await app.request(
      '/api/items',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'a'.repeat(120) }),
      },
      env,
    );
    expect(createItemResponseSchema.safeParse(await created.json()).success).toBe(true);

    const list = await app.request('/api/items', {}, env);
    const parsedList = listItemsResponseSchema.safeParse(await list.json());
    expect(parsedList.success).toBe(true);
    expect(parsedList.data?.items.length).toBeGreaterThan(0);
  });

  it('returns standard validation error envelope on invalid payload', async () => {
    const response = await app.request(
      '/api/items',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: '   ' }),
      },
      env,
    );

    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a title containing a NUL with a validation error instead of a D1 failure', async () => {
    const response = await app.request(
      '/api/items',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: '\u0000abc' }),
      },
      env,
    );

    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });
});
