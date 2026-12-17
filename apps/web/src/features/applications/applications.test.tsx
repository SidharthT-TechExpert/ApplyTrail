import { AccountStatus, Priority, StatusCategory, UserRole } from '@jobtrack/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { createQueryClient } from '@/lib/query-client';
import { AppRoutes } from '@/routes/AppRoutes';

const ownerUser = {
  id: 'u-1',
  email: 'owner@jobtrack.dev',
  role: UserRole.ADMIN,
  accountStatus: AccountStatus.ACTIVE,
  timezone: 'Asia/Kolkata',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const statuses = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Applied',
    slug: 'applied',
    category: StatusCategory.IN_PROGRESS,
    color: '#2563eb',
    sortOrder: 2,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Interview',
    slug: 'interview',
    category: StatusCategory.INTERVIEW,
    color: '#d97706',
    sortOrder: 6,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
];

const sampleApp = {
  id: '11111111-1111-4111-8111-111111111111',
  company: { id: 'c1', name: 'Acme Corp', website: null, logoUrl: null, location: 'Bengaluru' },
  jobTitle: 'Senior Backend Engineer',
  jobUrl: 'https://acme.example/jobs/1',
  canonicalJobUrl: 'https://acme.example/jobs/1',
  location: 'Remote',
  workMode: null,
  employmentType: null,
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: 'INR',
  experienceLevel: null,
  jobSource: { id: 's1', name: 'LinkedIn', isDefault: true },
  currentStatus: statuses[0],
  appliedAt: '2026-12-01T00:00:00.000Z',
  priority: Priority.HIGH,
  tags: [],
  nextFollowUpAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  statusChangedAt: '2026-12-01T00:00:00.000Z',
  archivedAt: null,
  deletedAt: null,
};

function renderAt(route: string) {
  const qc = createQueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider defaultTheme="light">
        <MemoryRouter initialEntries={[route]}>
          <AppRoutes />
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('Applications & Kanban Frontend Flows', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockApis() {
    return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      const method = init?.method ?? 'GET';

      if (url.endsWith('/auth/me')) {
        return Promise.resolve(new Response(JSON.stringify({ user: ownerUser }), { status: 200 }));
      }
      if (url.endsWith('/application-statuses')) {
        return Promise.resolve(new Response(JSON.stringify(statuses), { status: 200 }));
      }
      if (url.endsWith('/job-sources')) {
        return Promise.resolve(
          new Response(JSON.stringify([{ id: 's1', name: 'LinkedIn', isDefault: true }]), {
            status: 200,
          }),
        );
      }
      if (url.endsWith('/tags')) {
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      }
      if (url.endsWith('/applications/saved-views')) {
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      }
      if (url.includes('/applications?') || url.endsWith('/applications')) {
        if (method === 'POST') {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                ...sampleApp,
                jobDescription: null,
                notes: null,
                statusHistory: [],
              }),
              {
                status: 201,
              },
            ),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              items: [sampleApp],
              meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/applications/duplicates')) {
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      }
      if (url.endsWith(`/applications/${sampleApp.id}/status`) && method === 'PATCH') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              ...sampleApp,
              currentStatus: statuses[1],
              jobDescription: null,
              notes: null,
              statusHistory: [],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response('{}', { status: 200 }));
    });
  }

  it('renders applications table, validates add form, and updates status via dialog', async () => {
    const fetchSpy = mockApis();
    const user = userEvent.setup();

    renderAt('/applications');

    expect(await screen.findByText('Senior Backend Engineer')).toBeInTheDocument();
    expect(screen.getByText('Acme Corp')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Status' }));
    expect(
      await screen.findByRole('heading', { name: 'Update Application Status' }),
    ).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('New status'), statuses[1]!.id);
    await user.click(screen.getByRole('button', { name: 'Save Status' }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining(`/applications/${sampleApp.id}/status`),
        expect.objectContaining({ method: 'PATCH' }),
      );
    });
  });

  it('validates required fields on Add Application modal', async () => {
    mockApis();
    const user = userEvent.setup();

    renderAt('/applications');

    await user.click(await screen.findByRole('button', { name: 'Add Application' }));
    expect(await screen.findByRole('heading', { name: 'Add Job Application' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save Application' }));

    expect(await screen.findByText('Company name is required')).toBeInTheDocument();
    expect(await screen.findByText('Job title is required')).toBeInTheDocument();
  });

  it('renders Kanban Board columns and cards', async () => {
    mockApis();

    renderAt('/kanban');

    expect(await screen.findByRole('heading', { name: 'Kanban Board' })).toBeInTheDocument();
    expect(await screen.findByText('Senior Backend Engineer')).toBeInTheDocument();
    expect(screen.getByText('Interview')).toBeInTheDocument();
  });
});
