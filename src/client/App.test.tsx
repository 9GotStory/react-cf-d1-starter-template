import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { App } from './App';

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks();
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

    renderWithProviders(<App />, ['/health']);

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
    renderWithProviders(<App />, ['/does-not-exist']);

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Back to Items' }));

    expect(await screen.findByText('Existing item')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Page not found' })).not.toBeInTheDocument();
  });
});
