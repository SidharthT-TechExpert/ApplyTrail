import { expect, type Page, test } from '@playwright/test';

const STATUS_SAVED_ID = '11111111-1111-4111-8111-111111111101';
const STATUS_APPLIED_ID = '11111111-1111-4111-8111-111111111102';
const STATUS_INTERVIEW_ID = '11111111-1111-4111-8111-111111111103';

const BASE_STATUSES = [
  {
    id: STATUS_SAVED_ID,
    name: 'Interested / Saved',
    slug: 'interested-saved',
    category: 'SAVED',
    color: '#64748b',
    sortOrder: 1,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
  {
    id: STATUS_APPLIED_ID,
    name: 'Applied',
    slug: 'applied',
    category: 'IN_PROGRESS',
    color: '#2563eb',
    sortOrder: 2,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
  {
    id: STATUS_INTERVIEW_ID,
    name: 'Interview',
    slug: 'interview',
    category: 'INTERVIEW',
    color: '#6366f1',
    sortOrder: 5,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
];

async function setupE2EApiBridge(page: Page, initialRole: 'ADMIN' | 'USER' = 'ADMIN') {
  let loggedIn = false;
  const role = initialRole;
  const applications: Array<Record<string, unknown>> = [];
  const interviews: Array<Record<string, unknown>> = [];
  const reminders: Array<Record<string, unknown>> = [];

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = req.method();

    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });

    if (path === '/health') {
      return json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        checks: { database: { status: 'up', latencyMs: 2 }, redis: { status: 'up', latencyMs: 1 } },
      });
    }

    if (path === '/auth/csrf') {
      return json({ csrfToken: 'e2e-csrf-token' });
    }

    if (path === '/auth/config') {
      return json({ publicRegistrationEnabled: true });
    }

    if (path === '/auth/register' && method === 'POST') {
      loggedIn = true;
      const body = req.postDataJSON() as { email: string; fullName?: string; timezone?: string };
      return json(
        {
          user: {
            id: 'u-registered-1',
            email: body.email,
            fullName: body.fullName ?? null,
            role: 'USER',
            accountStatus: 'ACTIVE',
            timezone: body.timezone ?? 'Asia/Kolkata',
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
          },
        },
        201,
      );
    }

    if (path === '/auth/login' && method === 'POST') {
      loggedIn = true;
      return json({
        user: {
          id: role === 'ADMIN' ? 'u-admin-1' : 'u-user-1',
          email: role === 'ADMIN' ? 'owner@jobtrack.local' : 'user@jobtrack.local',
          role,
          accountStatus: 'ACTIVE',
          timezone: 'Asia/Kolkata',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      });
    }

    if (path === '/auth/me') {
      if (!loggedIn) return json({ message: 'Unauthorized' }, 401);
      return json({
        user: {
          id: role === 'ADMIN' ? 'u-admin-1' : 'u-user-1',
          email: role === 'ADMIN' ? 'owner@jobtrack.local' : 'user@jobtrack.local',
          role,
          accountStatus: 'ACTIVE',
          timezone: 'Asia/Kolkata',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      });
    }

    if (!loggedIn) return json({ message: 'Unauthorized' }, 401);

    if (path === '/application-statuses') return json(BASE_STATUSES);
    if (path === '/job-sources') return json([]);
    if (path === '/tags') return json([]);
    if (path === '/notifications') return json({ items: [], unreadCount: 0 });
    if (path === '/applications/saved-views') return json([]);
    if (path === '/applications/duplicates') return json([]);

    if (path === '/applications/extract' && method === 'POST') {
      const body = req.postDataJSON() as { url: string };
      return json({
        draft: {
          companyName: 'Extracted Corp',
          jobTitle: 'Extracted Staff Engineer',
          jobUrl: body.url,
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          salaryMin: null,
          salaryMax: null,
          salaryCurrency: null,
          experienceLevel: null,
          jobDescription: 'Extracted public role',
          companyWebsite: 'https://extracted.example.com',
          companyLocation: 'Bengaluru',
        },
        duplicates: [],
        message: 'Extracted job details. Review and save.',
      });
    }

    if (path === '/applications' && method === 'GET') {
      return json({
        items: applications,
        meta: { page: 1, limit: 20, total: applications.length, totalPages: 1 },
      });
    }

    if (path === '/applications' && method === 'POST') {
      const body = req.postDataJSON() as Record<string, unknown>;
      const num = applications.length + 1;
      const suffix = String(num).padStart(12, '0');
      const id = `22222222-2222-4222-8222-${suffix}`;
      const status = BASE_STATUSES.find((s) => s.id === body.currentStatusId) ?? BASE_STATUSES[1]!;
      const app = {
        id,
        company: {
          id: `33333333-3333-4333-8333-${suffix}`,
          name: String(body.companyName ?? 'Company'),
          website: null,
          location: null,
        },
        jobTitle: String(body.jobTitle ?? 'Engineer'),
        jobUrl: (body.jobUrl as string | undefined) ?? null,
        canonicalJobUrl: null,
        location: (body.location as string | undefined) ?? 'Remote',
        workMode: (body.workMode as string | undefined) ?? null,
        employmentType: (body.employmentType as string | undefined) ?? null,
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: null,
        experienceLevel: null,
        jobDescription: (body.jobDescription as string | undefined) ?? null,
        jobSource: null,
        currentStatus: status,
        appliedAt: new Date().toISOString(),
        priority: (body.priority as string | undefined) ?? 'MEDIUM',
        notes: (body.notes as string | undefined) ?? null,
        statusChangedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        archivedAt: null,
        deletedAt: null,
        nextFollowUpAt: null,
        tags: [],
        statusHistory: [
          {
            id: `hist-${id}-1`,
            previousStatus: null,
            newStatus: status,
            changedByUserId: 'u-admin-1',
            notes: 'Initial application status recorded',
            changedAt: new Date().toISOString(),
          },
        ],
      };
      applications.unshift(app);
      return json(app, 201);
    }

    const detailMatch = /^\/applications\/([^/]+)$/.exec(path);
    if (detailMatch && method === 'GET') {
      const found = applications.find((a) => a.id === detailMatch[1]);
      return found ? json(found) : json({ message: 'Not found' }, 404);
    }

    const statusMatch = /^\/applications\/([^/]+)\/status$/.exec(path);
    if (statusMatch && method === 'PATCH') {
      const found = applications.find((a) => a.id === statusMatch[1]);
      if (!found) return json({ message: 'Not found' }, 404);
      const body = req.postDataJSON() as { statusId: string; notes?: string };
      const nextStatus = BASE_STATUSES.find((s) => s.id === body.statusId) ?? BASE_STATUSES[2]!;
      const prevStatus = found.currentStatus;
      found.currentStatus = nextStatus;
      found.statusChangedAt = new Date().toISOString();
      const history = found.statusHistory as Array<Record<string, unknown>>;
      history.unshift({
        id: `hist-${history.length + 1}`,
        previousStatus: prevStatus,
        newStatus: nextStatus,
        changedByUserId: 'u-admin-1',
        notes: body.notes ?? null,
        changedAt: new Date().toISOString(),
      });
      return json(found);
    }

    if (path === '/interviews' && method === 'GET') return json(interviews);
    if (path === '/interviews' && method === 'POST') {
      const body = req.postDataJSON() as Record<string, unknown>;
      const app = applications.find((a) => a.id === body.applicationId);
      const num = interviews.length + 1;
      const suffix = String(num).padStart(12, '0');
      const item = {
        id: `44444444-4444-4444-8444-${suffix}`,
        applicationId: body.applicationId,
        companyName: (app?.company as { name: string } | undefined)?.name ?? 'Acme',
        jobTitle: String(app?.jobTitle ?? 'Engineer'),
        roundName: String(body.roundName),
        interviewType: body.interviewType,
        scheduledAt: body.scheduledAt,
        durationMinutes: body.durationMinutes ?? 60,
        timezone: 'Asia/Kolkata',
        meetingUrl: null,
        interviewerName: null,
        interviewerDetails: null,
        preparationNotes: null,
        questionsToPrepare: null,
        outcome: 'UPCOMING',
        feedback: null,
        followUpNotes: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      interviews.push(item);
      return json(item, 201);
    }

    if (path === '/reminders' && method === 'GET') return json(reminders);
    if (path === '/reminders' && method === 'POST') {
      const body = req.postDataJSON() as Record<string, unknown>;
      const app = applications.find((a) => a.id === body.applicationId);
      const num = reminders.length + 1;
      const suffix = String(num).padStart(12, '0');
      const rem = {
        id: `55555555-5555-4555-8555-${suffix}`,
        applicationId: body.applicationId,
        interviewId: null,
        companyName: (app?.company as { name: string } | undefined)?.name ?? 'Acme',
        jobTitle: String(app?.jobTitle ?? 'Engineer'),
        type: body.type,
        title: String(body.title),
        message: null,
        dueAt: body.dueAt,
        status: 'PENDING',
        completedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      reminders.push(rem);
      return json(rem, 201);
    }

    const completeMatch = /^\/reminders\/([^/]+)\/complete$/.exec(path);
    if (completeMatch && method === 'POST') {
      const found = reminders.find((r) => r.id === completeMatch[1]);
      if (found) {
        found.status = 'COMPLETED';
        found.completedAt = new Date().toISOString();
      }
      return json(found);
    }

    if (path === '/dashboard/overview') {
      return json({
        timezone: 'Asia/Kolkata',
        summary: {
          totalApplications: applications.length,
          jobsSaved: 0,
          jobsApplied: applications.length,
          applicationsInProgress: applications.length,
          interviewsScheduled: interviews.length,
          upcomingInterviews: interviews.length,
          offersReceived: 0,
          rejectedApplications: 0,
          pendingResponses: applications.length,
          followUpsDue: reminders.filter((r) => r.status === 'PENDING').length,
          applicationsWithNoResponse: 0,
          archivedApplications: 0,
        },
        conversions: {
          submittedDenominator: applications.length,
          responsesReceived: 0,
          interviewsObtained: interviews.length,
          offersReceived: 0,
          rejectionsReceived: 0,
          responseRatePct: 0,
          interviewConversionRatePct: 0,
          offerConversionRatePct: 0,
          rejectionRatePct: 0,
          formulaDefinitions: {
            denominator: 'Submitted excluding SAVED and WITHDRAWN.',
            responseRate: 'Responses / Denominator * 100.',
            interviewConversionRate: 'Interviews / Denominator * 100.',
            offerConversionRate: 'Offers / Denominator * 100.',
            rejectionRate: 'Rejections / Denominator * 100.',
          },
        },
        timing: {
          avgTimeToFirstResponseDays: null,
          avgTimeToInterviewDays: null,
          avgTimeToOfferDays: null,
        },
        statusDistribution: [],
        companyDistribution: [],
        locationDistribution: [],
        followUpAttention: [],
        goals: {
          weeklyTarget: 10,
          weeklyApplied: applications.length,
          weeklyPct: 10,
          monthlyTarget: 40,
          monthlyApplied: applications.length,
          monthlyPct: 5,
        },
      });
    }
    if (path === '/dashboard/trends') return json({ weekly: [], monthly: [] });
    if (path === '/dashboard/funnel') {
      return json({ stages: [], denominator: 0, excludedSavedAndWithdrawn: 0 });
    }

    if (path === '/import-export/jobs') {
      return json({ items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } });
    }
    if (path === '/import-export/csv/export' && method === 'POST') {
      return json({
        jobId: 'exp-1',
        filename: 'jobtrack-applications.csv',
        rowCount: applications.length,
        csvContent: 'companyName,jobTitle\nAcme Corp,Platform Engineer\n',
      });
    }
    if (path === '/import-export/restore' && method === 'POST') {
      const body = req.postDataJSON() as { mode: 'preview' | 'commit' };
      return json({
        mode: body.mode,
        jobId: body.mode === 'commit' ? 'res-1' : null,
        version: '1.0',
        exportedAt: '2026-12-18T00:00:00.000Z',
        summary: {
          companiesInBackup: 1,
          applicationsInBackup: 1,
          interviewsInBackup: 0,
          remindersInBackup: 0,
          tagsInBackup: 0,
          createdCompanies: 1,
          createdApplications: 1,
          skippedDuplicateApplications: 0,
          createdInterviews: 0,
          createdReminders: 0,
          createdTags: 0,
        },
      });
    }

    if (path.startsWith('/admin/')) {
      if (role !== 'ADMIN') return json({ message: 'Insufficient permissions' }, 403);
      if (path === '/admin/overview') {
        return json({
          users: { total: 1, active: 1, inactive: 0, suspended: 0 },
          health: {
            status: 'ok',
            timestamp: new Date().toISOString(),
            checks: { database: { status: 'up' }, redis: { status: 'up' } },
          },
          queues: { pendingJobs: 0, failedJobs: 0 },
          notifications: { total: 0, sent: 0, failed: 0, pending: 0 },
          recentAuditLogs: [],
        });
      }
    }

    return json({});
  });
}

test.describe('JobTrack End-to-End Flows', () => {
  test('walks through login, manual & URL-extracted application, status timeline, CSV export, backup restore, and admin route access', async ({
    page,
  }) => {
    await setupE2EApiBridge(page, 'ADMIN');
    await page.goto('/login');

    // 1. Login
    await page.getByLabel('Email address').fill('owner@jobtrack.local');
    await page.getByLabel('Password', { exact: true }).fill('StrongOwnerPass123!');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    // 2. Manual application creation + 3. URL extraction preview
    await page.getByRole('link', { name: 'Applications', exact: true }).click();
    await page.getByRole('button', { name: 'Add Application', exact: true }).click();
    await page.getByLabel(/Company Name/i).fill('Acme Corp');
    await page.getByLabel(/Job Title/i).fill('Platform Engineer');
    await page.getByRole('button', { name: /Save Application/i }).click();
    await expect(page.getByText('Platform Engineer')).toBeVisible();

    await page.getByRole('button', { name: 'Add Application', exact: true }).click();
    await page
      .getByPlaceholder('https://company.com/careers/role')
      .fill('https://careers.example.com/jobs/staff');
    await page.getByRole('button', { name: 'Extract', exact: true }).click();
    await expect(page.getByLabel(/Job Title/i)).toHaveValue('Extracted Staff Engineer');
    await page.getByRole('button', { name: /Save Application/i }).click();
    await expect(page.getByText('Extracted Staff Engineer')).toBeVisible();

    // 4 & 5. Update status and verify status timeline
    await page.getByRole('link', { name: 'Platform Engineer' }).click();
    await page.getByRole('button', { name: /Update Status/i }).click();
    await page.locator('select').first().selectOption(STATUS_INTERVIEW_ID);
    await page.getByRole('button', { name: /Save Status/i }).click();
    await page.getByRole('button', { name: /Status Timeline/i }).click();
    await expect(page.getByText('Permanent Status History')).toBeVisible();

    // 6. Schedule an interview round
    await page.getByRole('link', { name: 'Interviews' }).click();
    await page.getByRole('button', { name: /Add Interview/i }).click();
    await page.locator('#int-app').selectOption({ label: 'Acme Corp — Platform Engineer' });
    await page.getByLabel(/Round Name/i).fill('System Design Round');
    await page.getByRole('button', { name: /Schedule Interview/i }).click();
    await expect(page.getByText('System Design Round')).toBeVisible();

    // 7. Create and complete a follow-up reminder
    await page.getByRole('link', { name: 'Follow-ups' }).click();
    await page.getByRole('button', { name: /New Reminder/i }).click();
    await page.locator('#rem-app').selectOption({ label: 'Acme Corp — Platform Engineer' });
    await page.getByLabel(/Reminder Title/i).fill('Send thank-you email');
    await page.getByRole('button', { name: /Create Reminder/i }).click();
    await expect(page.getByText('Send thank-you email')).toBeVisible();
    await page
      .getByRole('button', { name: /^Complete$/i })
      .first()
      .click();
    await expect(page.getByText('Send thank-you email')).toHaveCount(0);

    // 8 & 9. CSV export + Backup restore confirmation
    await page.getByRole('link', { name: 'Import / Export' }).click();
    await page.getByRole('button', { name: /Export CSV/i }).click();
    await expect(page.getByText(/Exported 2 applications/i)).toBeVisible();

    await page.getByLabel(/Restore From Backup/i).setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          format: 'jobtrack-backup',
          version: '1.0',
          companies: [],
          applications: [],
        }),
      ),
    });
    await expect(page.getByText(/Restore Preview \(v1\.0\)/i)).toBeVisible();
    await page.getByRole('button', { name: /Confirm & Execute Restore/i }).click();
    await page.getByRole('button', { name: /Restore Data/i }).click();
    await expect(page.getByText(/Restored 1 applications/i)).toBeVisible();

    // 10. Admin routes accessible for ADMIN
    await page.getByRole('link', { name: 'Admin' }).click();
    await expect(page.getByText('Admin Control Plane')).toBeVisible();
  });

  test('redirects non-admin USER away from protected /admin routes', async ({ page }) => {
    await setupE2EApiBridge(page, 'USER');
    await page.goto('/login');
    await page.getByLabel('Email address').fill('user@jobtrack.local');
    await page.getByLabel('Password', { exact: true }).fill('StrongUserPass123!');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
  });

  test('allows new user signup from /login when public registration is enabled', async ({
    page,
  }) => {
    await setupE2EApiBridge(page, 'USER');
    await page.goto('/login');

    await page.getByRole('link', { name: 'Sign up' }).click();
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();

    await page.getByLabel('Full name').fill('John Doe');
    await page.getByLabel('Email address').fill('candidate@jobtrack.local');
    await page.getByLabel('Password', { exact: true }).fill('StrongSignupPass123!');
    await page.getByLabel('Confirm password', { exact: true }).fill('StrongSignupPass123!');
    await page.getByRole('button', { name: 'Create Account' }).click();

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('John Doe')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
  });
});
