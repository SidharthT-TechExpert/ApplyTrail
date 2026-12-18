import { AccountStatus, UserRole } from '@jobtrack/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AdminOverviewPage } from '@/features/admin/AdminOverviewPage';
import { AdminQueuesPage } from '@/features/admin/AdminSystemViews';
import { AdminUsersPage } from '@/features/admin/AdminUsersPage';

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({
    user: { id: 'admin-1', email: 'owner@jobtrack.local', timezone: 'Asia/Kolkata' },
  }),
}));

const updateUserStatusMutate = vi.fn().mockResolvedValue({});

vi.mock('@/hooks/use-admin', () => ({
  useAdminOverviewQuery: () => ({
    data: {
      users: { total: 2, active: 1, inactive: 0, suspended: 1 },
      health: {
        status: 'ok',
        timestamp: '2026-12-18T00:00:00.000Z',
        checks: { database: { status: 'up' }, redis: { status: 'up' } },
      },
      queues: { pendingJobs: 3, failedJobs: 1 },
      notifications: { total: 10, sent: 9, failed: 1, pending: 0 },
      recentAuditLogs: [
        {
          id: 'aud-1',
          actorUserId: 'admin-1',
          actorEmail: 'owner@jobtrack.local',
          action: 'USER_STATUS_CHANGED',
          entityType: 'User',
          entityId: 'user-2',
          outcome: 'SUCCESS',
          ipAddress: '127.0.0.1',
          metadata: null,
          createdAt: '2026-12-18T00:00:00.000Z',
        },
      ],
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useAdminUsersQuery: () => ({
    data: {
      items: [
        {
          id: 'admin-1',
          email: 'owner@jobtrack.local',
          role: UserRole.ADMIN,
          accountStatus: AccountStatus.ACTIVE,
          timezone: 'Asia/Kolkata',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
          usage: { applicationsCount: 12, interviewsCount: 4, remindersCount: 3 },
        },
        {
          id: 'user-2',
          email: 'beta@example.com',
          role: UserRole.USER,
          accountStatus: AccountStatus.ACTIVE,
          timezone: 'Asia/Kolkata',
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
          usage: { applicationsCount: 5, interviewsCount: 1, remindersCount: 2 },
        },
      ],
      meta: { page: 1, limit: 25, total: 2, totalPages: 1 },
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useUpdateAdminUserStatusMutation: () => ({
    mutateAsync: updateUserStatusMutate,
    isPending: false,
  }),
  useAdminQueuesQuery: () => ({
    data: [
      {
        name: 'jobtrack-reminders',
        waiting: 1,
        active: 0,
        delayed: 2,
        completed: 14,
        failed: 0,
        recentFailedJobs: [],
      },
    ],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

function renderAdmin(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 8 Admin Dashboard UI', () => {
  it('renders platform overview metrics and audit activity', () => {
    renderAdmin(<AdminOverviewPage />);
    expect(screen.getByText('Admin Control Plane')).toBeInTheDocument();
    expect(screen.getByText('USER_STATUS_CHANGED')).toBeInTheDocument();
    expect(screen.getByText('Operational')).toBeInTheDocument();
  });

  it('requires ConfirmDialog before suspending another user and hides suspend for self', async () => {
    const user = userEvent.setup();
    renderAdmin(<AdminUsersPage />);
    expect(screen.getByText('Current Owner')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Suspend/i }));
    expect(screen.getByText(/Change status to SUSPENDED/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Confirm Status Change/i }));
    expect(updateUserStatusMutate).toHaveBeenCalledWith({
      id: 'user-2',
      accountStatus: AccountStatus.SUSPENDED,
    });
  });

  it('renders BullMQ queue metrics', () => {
    renderAdmin(<AdminQueuesPage />);
    expect(screen.getByText('jobtrack-reminders')).toBeInTheDocument();
    expect(screen.getByText(/Delayed: 2/i)).toBeInTheDocument();
  });
});
