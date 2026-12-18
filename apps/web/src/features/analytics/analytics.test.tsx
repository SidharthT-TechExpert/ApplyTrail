import { StatusCategory } from '@jobtrack/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';

vi.mock('recharts', async () => {
  const React = await import('react');
  return {
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="chart-container">{children}</div>
    ),
    AreaChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    BarChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    PieChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    Pie: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    Cell: () => null,
    Area: () => null,
    Bar: () => null,
    CartesianGrid: () => null,
    Legend: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
  };
});

vi.mock('@/hooks/use-applications', () => ({
  useApplicationStatuses: () => ({ data: [] }),
  useJobSources: () => ({ data: [] }),
  useApplicationsList: () => ({ data: { items: [] }, isLoading: false }),
  useApplicationMutations: () => ({
    create: { mutateAsync: vi.fn(), isPending: false },
    update: { mutateAsync: vi.fn(), isPending: false },
    updateStatus: { mutateAsync: vi.fn(), isPending: false },
    extractUrl: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

vi.mock('@/hooks/use-engagement', () => ({
  useRemindersQuery: () => ({ data: [] }),
}));

vi.mock('@/hooks/use-system-health', () => ({
  useSystemHealth: () => ({
    data: {
      status: 'ok',
      timestamp: '2026-12-18T00:00:00.000Z',
      checks: { database: { status: 'up' }, redis: { status: 'up' } },
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

const overviewFixture = {
  timezone: 'Asia/Kolkata',
  summary: {
    totalApplications: 14,
    jobsSaved: 2,
    jobsApplied: 12,
    applicationsInProgress: 6,
    interviewsScheduled: 4,
    upcomingInterviews: 2,
    offersReceived: 1,
    rejectedApplications: 3,
    pendingResponses: 4,
    followUpsDue: 1,
    applicationsWithNoResponse: 2,
    archivedApplications: 1,
  },
  conversions: {
    submittedDenominator: 10,
    responsesReceived: 6,
    interviewsObtained: 4,
    offersReceived: 1,
    rejectionsReceived: 3,
    responseRatePct: 60,
    interviewConversionRatePct: 40,
    offerConversionRatePct: 10,
    rejectionRatePct: 30,
    formulaDefinitions: {
      denominator: 'Submitted excluding SAVED and WITHDRAWN.',
      responseRate: 'Responses / Denominator * 100.',
      interviewConversionRate: 'Interviews / Denominator * 100.',
      offerConversionRate: 'Offers / Denominator * 100.',
      rejectionRate: 'Rejections / Denominator * 100.',
    },
  },
  timing: {
    avgTimeToFirstResponseDays: 3.5,
    avgTimeToInterviewDays: 7.2,
    avgTimeToOfferDays: 18,
  },
  statusDistribution: [{ key: 's1', label: 'Applied', count: 4 }],
  companyDistribution: [{ key: 'Acme', label: 'Acme', count: 2 }],
  locationDistribution: [{ key: 'Remote', label: 'Remote', count: 8 }],
  followUpAttention: [
    {
      id: 'app-stale-1',
      companyName: 'StaleCo',
      jobTitle: 'Staff Engineer',
      statusName: 'Applied',
      appliedAt: '2026-12-01T10:00:00.000Z',
      daysSinceStatusChange: 8,
    },
  ],
  goals: {
    weeklyTarget: 10,
    weeklyApplied: 5,
    weeklyPct: 50,
    monthlyTarget: 40,
    monthlyApplied: 12,
    monthlyPct: 30,
  },
};

vi.mock('@/hooks/use-analytics', () => ({
  useDashboardOverviewQuery: () => ({
    data: overviewFixture,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useDashboardTrendsQuery: () => ({
    data: {
      weekly: [
        { bucket: '2026-12-14', label: 'Wk 2026-12-14', applications: 5, interviews: 2, offers: 1 },
      ],
      monthly: [
        { bucket: '2026-12', label: '2026-12', applications: 12, interviews: 4, offers: 1 },
      ],
    },
  }),
  useDashboardFunnelQuery: () => ({
    data: {
      denominator: 10,
      excludedSavedAndWithdrawn: 2,
      stages: [{ stage: 'Submitted', count: 10, conversionFromSubmittedPct: 100 }],
    },
  }),
  useAnalyticsOverviewQuery: () => ({
    data: {
      ...overviewFixture,
      trends: { weekly: [], monthly: [] },
      funnel: { denominator: 10, excludedSavedAndWithdrawn: 2, stages: [] },
      interviewOutcomes: [{ key: 'PASSED', label: 'PASSED', count: 2 }],
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useAnalyticsSourcesQuery: () => ({
    data: [
      {
        sourceId: 'src-1',
        sourceName: 'Referral',
        totalApplied: 4,
        interviews: 3,
        offers: 1,
        interviewRatePct: 75,
        offerRatePct: 25,
      },
    ],
  }),
  useAnalyticsStatusDurationQuery: () => ({
    data: [
      {
        statusId: 'st-1',
        statusName: 'Screening',
        category: StatusCategory.IN_PROGRESS,
        color: '#0ea5e9',
        avgDays: 4.5,
        sampleCount: 4,
      },
    ],
  }),
}));

function renderPage(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 6 Dashboard & Analytics UI', () => {
  it('renders modern ApplyTrail summary cards, status donut, and expandable extended metrics on Dashboard', async () => {
    const user = userEvent.setup();
    renderPage(<DashboardPage />);
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Total Applications')).toBeInTheDocument();
    expect(screen.getByText('Application Status Overview')).toBeInTheDocument();
    expect(screen.getByText('Recent Updates')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'My Applications' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Extended metrics & goals/i }));
    expect(screen.getByText('Jobs Saved')).toBeInTheDocument();
    expect(screen.getByText('Jobs Applied')).toBeInTheDocument();
    expect(screen.getByText('Follow-ups Due')).toBeInTheDocument();
    expect(screen.getByText('Archived')).toBeInTheDocument();
    expect(screen.getByText('StaleCo')).toBeInTheDocument();
    expect(screen.getByText('5 / 10 (50%)')).toBeInTheDocument();
  });

  it('renders documented conversion formulas and job source table on Analytics', () => {
    renderPage(<AnalyticsPage />);
    expect(screen.getByText('Documented Conversion Formulas')).toBeInTheDocument();
    expect(screen.getByText(/Submitted excluding SAVED and WITHDRAWN/i)).toBeInTheDocument();
    expect(screen.getByText('Referral')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
  });
});
