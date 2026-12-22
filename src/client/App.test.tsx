import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

function renderApp(initialEntries: string[] = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('App', () => {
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
    renderApp(['/']);

    expect(await screen.findByText('Existing item')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Item title'), 'New offline item');
    await user.click(screen.getByRole('button', { name: /add item/i }));

    await waitFor(() => {
      expect(screen.getByText('New offline item')).toBeInTheDocument();
    });
  });

  it('navigates to the health route and renders worker status', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

      if (url.endsWith('/api/health')) {
        return Response.json({
          status: 'ok',
          environment: 'local',
          database: 'connected',
        });
      }

      return Response.json({ items: [] });
    });

    renderApp(['/health']);

    expect(await screen.findByText('connected')).toBeInTheDocument();
    expect(screen.getByText('local')).toBeInTheDocument();
  });

  it('shows a not-found page with the primary navigation and a way back to Items', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({
        items: [{ id: 1, title: 'Existing item', createdAt: '2026-11-29T00:00:00.000Z' }],
      }),
    );

    const user = userEvent.setup();
    renderApp(['/does-not-exist']);

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Back to Items' }));

    expect(await screen.findByText('Existing item')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Page not found' })).not.toBeInTheDocument();
  });

  it('contains a crashing page behind an error fallback and keeps the primary navigation', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // A malformed payload makes the Items page throw while rendering.
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ items: null }));

    renderApp(['/']);

    expect(
      await screen.findByRole('heading', { name: 'Something went wrong' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
  });

  it('recovers from a crashed page when navigating to another route', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

      if (url.endsWith('/api/health')) {
        return Response.json({ status: 'ok', environment: 'local', database: 'connected' });
      }

      // A malformed payload makes the Items page throw while rendering.
      return Response.json({ items: null });
    });

    const user = userEvent.setup();
    renderApp(['/']);

    expect(
      await screen.findByRole('heading', { name: 'Something went wrong' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Health' }));

    expect(await screen.findByText('connected')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Something went wrong' })).not.toBeInTheDocument();
  });
});
