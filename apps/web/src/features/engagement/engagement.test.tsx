import {
  DEFAULT_REMINDER_SETTINGS,
  InterviewOutcome,
  InterviewType,
  NotificationChannel,
  NotificationStatus,
  Priority,
  ReminderStatus,
  ReminderType,
  StatusCategory,
  UserRole,
} from '@jobtrack/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InterviewsPage } from '@/features/interviews/InterviewsPage';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { RemindersPage } from '@/features/reminders/RemindersPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      email: 'owner@jobtrack.local',
      role: UserRole.ADMIN,
      timezone: 'Asia/Kolkata',
    },
    isLoading: false,
    isAuthenticated: true,
  }),
  useChangePassword: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
  useUpdateProfile: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
}));

vi.mock('@/hooks/use-applications', () => ({
  useApplicationsList: () => ({
    data: {
      items: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          company: { id: 'comp-1', name: 'Acme Corp', website: null, location: null },
          jobTitle: 'Senior Backend Engineer',
          location: 'Remote',
          workMode: null,
          employmentType: null,
          jobSource: null,
          currentStatus: {
            id: 'st-1',
            name: 'Interview',
            slug: 'interview',
            category: StatusCategory.INTERVIEW,
            color: '#6366f1',
            sortOrder: 5,
            isSystem: true,
            isTerminal: false,
            isActive: true,
          },
          priority: Priority.HIGH,
          appliedAt: '2026-12-10T10:00:00.000Z',
          statusChangedAt: '2026-12-12T10:00:00.000Z',
          updatedAt: '2026-12-12T10:00:00.000Z',
          createdAt: '2026-12-10T10:00:00.000Z',
          archivedAt: null,
          deletedAt: null,
          nextFollowUpAt: null,
          tags: [],
        },
      ],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    },
  }),
}));

const completeMutateAsync = vi.fn().mockResolvedValue({});
const markReadMutate = vi.fn();
const mockPrefsData = {
  defaultReminderDays: DEFAULT_REMINDER_SETTINGS.followUpAfterApplyDays,
  timezone: 'Asia/Kolkata',
  notificationPreferences: {
    inApp: true,
    email: false,
    browserPush: false,
    followUpAfterApplyDays: 5,
    noResponseDays: 14,
    interviewReminderHoursBefore: [24, 1],
  },
  dashboardPreferences: {},
};

vi.mock('@/hooks/use-engagement', () => ({
  useInterviewsQuery: () => ({
    data: [
      {
        id: 'int-1',
        applicationId: '11111111-1111-4111-8111-111111111111',
        companyName: 'Acme Corp',
        jobTitle: 'Senior Backend Engineer',
        roundName: 'System Design Round',
        interviewType: InterviewType.TECHNICAL,
        scheduledAt: new Date(Date.now() + 72 * 3_600_000).toISOString(),
        durationMinutes: 60,
        timezone: 'Asia/Kolkata',
        meetingUrl: 'https://meet.example.com/room',
        interviewerName: 'Ada Lovelace',
        interviewerDetails: null,
        preparationNotes: 'Distributed queues & Postgres indexing',
        questionsToPrepare: null,
        outcome: InterviewOutcome.UPCOMING,
        feedback: null,
        followUpNotes: null,
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-10T10:00:00.000Z',
      },
    ],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useCreateInterviewMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateInterviewMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteInterviewMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRemindersQuery: () => ({
    data: [
      {
        id: 'rem-1',
        applicationId: '11111111-1111-4111-8111-111111111111',
        interviewId: null,
        companyName: 'Acme Corp',
        jobTitle: 'Senior Backend Engineer',
        type: ReminderType.FOLLOW_UP,
        title: 'Check recruiter update',
        message: 'Ask about next panel dates',
        dueAt: new Date(Date.now() + 3_600_000).toISOString(),
        status: ReminderStatus.PENDING,
        completedAt: null,
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-10T10:00:00.000Z',
      },
    ],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useCreateReminderMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCompleteReminderMutation: () => ({ mutateAsync: completeMutateAsync, isPending: false }),
  useSnoozeReminderMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteReminderMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useNotificationsQuery: () => ({
    data: {
      unreadCount: 1,
      items: [
        {
          id: 'notif-1',
          type: 'REMINDER_FOLLOW_UP',
          title: 'Follow up with Acme Corp',
          message: 'Reminder due today',
          channel: NotificationChannel.IN_APP,
          status: NotificationStatus.SENT,
          readAt: null,
          createdAt: new Date().toISOString(),
        },
      ],
    },
  }),
  useMarkNotificationReadMutation: () => ({ mutate: markReadMutate, isPending: false }),
  useMarkAllNotificationsReadMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useFetchVapidPublicKeyMutation: () => ({
    mutateAsync: vi.fn().mockResolvedValue({ publicKey: null }),
    isPending: false,
  }),
  useRegisterPushSubscriptionMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUserPreferencesQuery: () => ({
    data: mockPrefsData,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useUpdateUserPreferencesMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 5 engagement features', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders interviews and toggles between list and calendar views', async () => {
    const user = userEvent.setup();
    renderWithProviders(<InterviewsPage />);
    expect(screen.getByText('System Design Round')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Upcoming Rounds/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Calendar/i }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /Upcoming Rounds/i })).not.toBeInTheDocument();
      expect(screen.getByText('System Design Round')).toBeInTheDocument();
    });
  });

  it('completes a follow-up reminder from the reminders workspace', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RemindersPage />);
    expect(screen.getByText('Check recruiter update')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Complete$/i }));
    expect(completeMutateAsync).toHaveBeenCalledWith('rem-1');
  });

  it('displays unread notifications badge and marks item read', async () => {
    const user = userEvent.setup();
    renderWithProviders(<NotificationBell />);
    const bell = screen.getByRole('button', { name: /Notifications \(1 unread\)/i });
    await user.click(bell);

    expect(screen.getByText('Follow up with Acme Corp')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Mark "Follow up with Acme Corp" read/i }));
    expect(markReadMutate).toHaveBeenCalledWith('notif-1');
  });

  it('renders timezone and notification channel preferences in Settings', () => {
    renderWithProviders(<SettingsPage />);
    expect(screen.getByLabelText(/Display Timezone/i)).toHaveValue('Asia/Kolkata');
    expect(screen.getByLabelText(/In-app notifications/i)).toBeChecked();
    expect(screen.getByRole('button', { name: /Save Preferences/i })).toBeInTheDocument();
  });
});
