import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from './components/theme/ThemeProvider';
import { createQueryClient } from './lib/query-client';
import { AppRoutes } from './routes/AppRoutes';

function renderWithRoute(initialRoute: string) {
  const testQueryClient = createQueryClient();
  return render(
    <QueryClientProvider client={testQueryClient}>
      <ThemeProvider defaultTheme="light">
        <MemoryRouter initialEntries={[initialRoute]}>
          <AppRoutes />
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('JobTrack Foundation App', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.classList.remove('dark');
    window.localStorage.clear();
  });

  it('renders UserLayout workspace and live API health status', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'ok',
          timestamp: '2026-12-17T00:00:00.000Z',
          checks: { database: { status: 'up' }, redis: { status: 'up' } },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    renderWithRoute('/');

    expect(screen.getByText('Application Workspace')).toBeInTheDocument();
    expect(screen.getByText('Personal ATS Workspace')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Operational')).toBeInTheDocument();
    });
    expect(screen.getByText('PostgreSQL: up')).toBeInTheDocument();
    expect(screen.getByText('Redis: up')).toBeInTheDocument();
  });

  it('renders separate AdminLayout on /admin routes and handles degraded health', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'degraded',
          timestamp: '2026-12-17T00:00:00.000Z',
          checks: { database: { status: 'down' }, redis: { status: 'up' } },
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    renderWithRoute('/admin');

    expect(screen.getByText('Platform Administration')).toBeInTheDocument();
    expect(screen.getByText('Admin Control Plane')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Degraded')).toBeInTheDocument();
    });
  });

  it('toggles between light and dark themes and supports Retry when API is offline', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'ok',
            timestamp: '2026-12-17T00:00:00.000Z',
            checks: { database: { status: 'up' }, redis: { status: 'up' } },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    const user = userEvent.setup();

    renderWithRoute('/');

    const toggle = screen.getByRole('button', { name: 'Switch to dark theme' });
    await user.click(toggle);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument();

    const retryButton = await screen.findByRole('button', { name: 'Retry' });
    await user.click(retryButton);

    await waitFor(() => {
      expect(screen.getByText('Operational')).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });
});
