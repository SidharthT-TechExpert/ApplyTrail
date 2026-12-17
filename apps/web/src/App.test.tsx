import { AccountStatus, UserRole } from '@jobtrack/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from './components/theme/ThemeProvider';
import { createQueryClient } from './lib/query-client';
import { AppRoutes } from './routes/AppRoutes';

const adminUser = {
  id: 'u-admin',
  email: 'owner@jobtrack.dev',
  role: UserRole.ADMIN,
  accountStatus: AccountStatus.ACTIVE,
  timezone: 'Asia/Kolkata',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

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

function mockAuthenticatedFetch(options?: { failFirstHealth?: boolean }) {
  let healthCalls = 0;
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
    if (url.endsWith('/auth/me')) {
      return Promise.resolve(
        new Response(JSON.stringify({ user: adminUser }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }
    if (url.endsWith('/health')) {
      healthCalls += 1;
      if (options?.failFirstHealth && healthCalls <= 2) {
        return Promise.reject(new Error('offline'));
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            status: 'ok',
            timestamp: '2026-12-17T00:00:00.000Z',
            checks: { database: { status: 'up' }, redis: { status: 'up' } },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    }
    return Promise.resolve(new Response('{}', { status: 200 }));
  });
}

describe('JobTrack Foundation App', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.classList.remove('dark');
    window.localStorage.clear();
  });

  it('renders UserLayout workspace and live API health status for authenticated owner', async () => {
    mockAuthenticatedFetch();

    renderWithRoute('/');

    await waitFor(() => {
      expect(screen.getByText('Application Workspace')).toBeInTheDocument();
    });
    expect(screen.getByText('Personal ATS Workspace')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Operational')).toBeInTheDocument();
    });
  });

  it('renders separate AdminLayout on /admin routes for ADMIN user', async () => {
    mockAuthenticatedFetch();

    renderWithRoute('/admin');

    await waitFor(() => {
      expect(screen.getByText('Platform Administration')).toBeInTheDocument();
    });
    expect(screen.getByText('Admin Control Plane')).toBeInTheDocument();
  });

  it('toggles between light and dark themes and supports Retry when API is offline', async () => {
    mockAuthenticatedFetch({ failFirstHealth: true });
    const user = userEvent.setup();

    renderWithRoute('/');

    const toggle = await screen.findByRole('button', { name: 'Switch to dark theme' });
    await user.click(toggle);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument();

    const retryButton = await screen.findByRole('button', { name: 'Retry' });
    await user.click(retryButton);

    await waitFor(() => {
      expect(screen.getByText('Operational')).toBeInTheDocument();
    });
  });
});
