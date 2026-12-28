import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { App } from './App';

// No API response can crash a page, because responses are validated. Crash the Items page itself.
vi.mock('@/modules/items/items-page', () => ({
  ItemsPage: () => {
    throw new Error('Items page crashed');
  },
}));

describe('App when a page crashes', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ status: 'ok', environment: 'local', database: 'connected' }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the error fallback and keeps the primary navigation', () => {
    renderWithProviders(<App />, ['/']);

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
  });

  it('recovers when navigating to another route', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, ['/']);

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Health' }));

    expect(await screen.findByText('connected')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Something went wrong' })).not.toBeInTheDocument();
  });
});
