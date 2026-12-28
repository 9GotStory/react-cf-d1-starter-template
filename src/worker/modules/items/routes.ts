import { zValidator } from '@hono/zod-validator';
import { createItemSchema } from '@shared/schemas/items';
import { Hono } from 'hono';
import type { AppEnv } from '../../lib/app-env';
import { rejectInvalid } from '../../lib/validation';
import { createItem, listItems } from './repository';

export const itemsRoutes = new Hono<AppEnv>()
  .get('/', async (c) => {
    const items = await listItems(c.env.DB);
    return c.json({ items });
  })
  .post('/', zValidator('json', createItemSchema, rejectInvalid), async (c) => {
    const { title } = c.req.valid('json');
    const item = await createItem(c.env.DB, title);
    return c.json({ item }, 201);
  });
