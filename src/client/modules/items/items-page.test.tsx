import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { ItemsPage } from './items-page';

describe('ItemsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads items and submits a new item', async () => {
    const items = [{ id: 1, title: 'Existing item', createdAt: '2026-11-29T00:00:00.000Z' }];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

      if (url.endsWith('/api/items') && (!init?.method || init.method === 'GET')) {
        return Response.json({ items });
      }

      if (url.endsWith('/api/items') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { title: string };
        const created = { id: 2, title: body.title, createdAt: '2026-11-29T00:01:00.000Z' };
        items.unshift(created);
        return Response.json({ item: created }, { status: 201 });
      }

      return Response.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, { status: 404 });
    });

    const user = userEvent.setup();
    renderWithProviders(<ItemsPage />);

    expect(await screen.findByText('Existing item')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Item title'), 'New offline item');
    await user.click(screen.getByRole('button', { name: /add item/i }));

    await waitFor(() => {
      expect(screen.getByText('New offline item')).toBeInTheDocument();
    });
  });

  it('reports a malformed items response on the page instead of crashing', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ items: null }));

    renderWithProviders(<ItemsPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to load items: The server returned an unexpected response',
    );
    expect(screen.getByLabelText('Item title')).toBeInTheDocument();
  });

  it('shows a saved item when the create response is malformed, so it is not added twice', async () => {
    const items: Array<{ id: number; title: string; createdAt: string }> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      if (init?.method === 'POST') {
        items.push({ id: 1, title: 'New item', createdAt: '2026-11-29T00:00:00.000Z' });
        return Response.json({ item: { id: 'not-a-number' } }, { status: 201 });
      }

      return Response.json({ items });
    });

    const user = userEvent.setup();
    renderWithProviders(<ItemsPage />);

    await user.type(await screen.findByLabelText('Item title'), 'New item');
    await user.click(screen.getByRole('button', { name: /add item/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The item may already be saved. Check the list before adding it again.',
    );
    expect(await screen.findByText('New item')).toBeInTheDocument();
  });
});
