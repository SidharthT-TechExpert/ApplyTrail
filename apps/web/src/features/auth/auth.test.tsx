import { AccountStatus, UserRole } from '@jobtrack/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { createQueryClient } from '@/lib/query-client';
import { AppRoutes } from '@/routes/AppRoutes';

const regularUser = {
  id: 'u-regular',
  email: 'user@jobtrack.dev',
  role: UserRole.USER,
  accountStatus: AccountStatus.ACTIVE,
  timezone: 'Asia/Kolkata',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function renderApp(initialRoute: string) {
  const qc = createQueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider defaultTheme="light">
        <MemoryRouter initialEntries={[initialRoute]}>
          <AppRoutes />
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('Authentication & Route Guards', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated requests to /login and validates form inputs', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ statusCode: 401, message: 'Authentication required' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const user = userEvent.setup();

    renderApp('/');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(await screen.findByText('Password must be at least 8 characters')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(
      await screen.findByRole('heading', { name: 'Password Recovery Help' }),
    ).toBeInTheDocument();
  });

  it('logs in via LoginPage and redirects to workspace', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.endsWith('/auth/me')) {
        return Promise.resolve(
          new Response(JSON.stringify({ statusCode: 401, message: 'Authentication required' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.endsWith('/auth/login')) {
        return Promise.resolve(
          new Response(JSON.stringify({ user: regularUser }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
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
    });
    const user = userEvent.setup();

    renderApp('/login');

    await user.type(await screen.findByLabelText('Email address'), 'user@jobtrack.dev');
    await user.type(screen.getByLabelText('Password'), 'Password1234!');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(screen.getByText('Application Workspace')).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('redirects non-ADMIN user away from /admin to /', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.endsWith('/auth/me')) {
        return Promise.resolve(
          new Response(JSON.stringify({ user: regularUser }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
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
    });

    renderApp('/admin');

    await waitFor(() => {
      expect(screen.getByText('Application Workspace')).toBeInTheDocument();
    });
    expect(screen.queryByText('Platform Administration')).not.toBeInTheDocument();
  });

  it('supports self-registration on /register when public registration is enabled', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.endsWith('/auth/me')) {
        return Promise.resolve(
          new Response(JSON.stringify({ statusCode: 401, message: 'Authentication required' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.endsWith('/auth/config')) {
        return Promise.resolve(
          new Response(JSON.stringify({ publicRegistrationEnabled: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.endsWith('/auth/csrf')) {
        return Promise.resolve(
          new Response(JSON.stringify({ csrfToken: 'csrf-1' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.endsWith('/auth/register')) {
        return Promise.resolve(
          new Response(JSON.stringify({ user: regularUser }), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });
    const user = userEvent.setup();

    renderApp('/login');

    const createLink = await screen.findByRole('link', { name: 'Sign up' });
    await user.click(createLink);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('Full name'), 'Jane Doe');
    await user.type(screen.getByLabelText('Email address'), 'newuser@jobtrack.dev');
    await user.type(screen.getByLabelText('Password'), 'StrongSignup123!');
    await user.type(screen.getByLabelText('Confirm password'), 'StrongSignup123!');
    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    await waitFor(() => {
      expect(screen.getByText('Application Workspace')).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('shows disabled notice on /register when public registration is turned off', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.endsWith('/auth/config')) {
        return Promise.resolve(
          new Response(JSON.stringify({ publicRegistrationEnabled: false }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ statusCode: 401, message: 'Authentication required' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    renderApp('/register');

    expect(
      await screen.findByText(/Public account registration is currently disabled/i),
    ).toBeInTheDocument();
  });

  it('hides signup link on /login when public registration is disabled', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.endsWith('/auth/config')) {
        return Promise.resolve(
          new Response(JSON.stringify({ publicRegistrationEnabled: false }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ statusCode: 401, message: 'Authentication required' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    renderApp('/login');
    await screen.findByRole('heading', { name: 'Welcome back' });
    expect(screen.queryByRole('link', { name: 'Sign up' })).not.toBeInTheDocument();
  });

  it('validates RegisterPage inputs and surfaces duplicate conflict errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.endsWith('/auth/config')) {
        return Promise.resolve(
          new Response(JSON.stringify({ publicRegistrationEnabled: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.endsWith('/auth/csrf')) {
        return Promise.resolve(
          new Response(JSON.stringify({ csrfToken: 'csrf-1' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.endsWith('/auth/register')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              statusCode: 409,
              message: 'An account with this email already exists',
            }),
            { status: 409, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ statusCode: 401, message: 'Authentication required' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    const user = userEvent.setup();
    renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });

    await user.type(await screen.findByLabelText('Email address'), 'not-an-email');
    await user.type(screen.getByLabelText('Password'), '            ');
    await user.type(screen.getByLabelText('Confirm password'), 'different-pass-1');
    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(await screen.findByText('Password must have 12+ non-space chars')).toBeInTheDocument();
    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Email address'));
    await user.type(screen.getByLabelText('Email address'), 'dup@jobtrack.dev');
    await user.clear(screen.getByLabelText('Password'));
    await user.type(screen.getByLabelText('Password'), 'StrongSignup123!');
    await user.clear(screen.getByLabelText('Confirm password'));
    await user.type(screen.getByLabelText('Confirm password'), 'StrongSignup123!');
    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(
      await screen.findByText('An account with this email already exists'),
    ).toBeInTheDocument();
  });
});
