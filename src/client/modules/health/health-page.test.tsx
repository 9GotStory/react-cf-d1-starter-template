import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { HealthPage } from './health-page';

describe('HealthPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports a malformed health response on the page', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ status: 'ok' }));

    renderWithProviders(<HealthPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Health check failed: The server returned an unexpected response',
    );
  });
});
