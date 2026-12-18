import { useState } from 'react';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  useAdminAuditLogsQuery,
  useAdminConfigQuery,
  useAdminImportExportJobsQuery,
  useAdminNotificationsQuery,
  useAdminQueuesQuery,
  useAdminSystemHealthQuery,
} from '@/hooks/use-admin';
import { useAuth } from '@/hooks/use-auth';
import { formatDateTime } from '@/lib/date-utils';

export function AdminHealthPage() {
  const { data, isLoading, isError, refetch } = useAdminSystemHealthQuery();
  if (isLoading) return <LoadingSkeleton rows={3} />;
  if (isError || !data) {
    return (
      <ErrorState
        message="Unable to load system health."
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">System Health</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>PostgreSQL (Neon)</CardTitle>
            <CardDescription>Primary persistent source of truth</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <Badge variant={data.checks.database.status === 'up' ? 'default' : 'destructive'}>
              {data.checks.database.status.toUpperCase()}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {data.checks.database.latencyMs ?? 0} ms
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Redis & BullMQ</CardTitle>
            <CardDescription>Queue & cache layer</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <Badge variant={data.checks.redis.status === 'up' ? 'default' : 'destructive'}>
              {data.checks.redis.status.toUpperCase()}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {data.checks.redis.latencyMs ?? 0} ms
            </span>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function AdminQueuesPage() {
  const { data: queues = [], isLoading, isError, refetch } = useAdminQueuesQuery();
  if (isLoading) return <LoadingSkeleton rows={4} />;
  if (isError) {
    return (
      <ErrorState
        message="Unable to load BullMQ queue metrics."
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Queue Monitoring</h1>
      {queues.length === 0 ? (
        <EmptyState
          title="No queues registered"
          description="BullMQ worker queues were not detected."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {queues.map((q) => (
            <Card key={q.name} className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>{q.name}</CardTitle>
                <CardDescription>BullMQ worker queue status</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <span>Waiting: {q.waiting}</span>
                  <span>Active: {q.active}</span>
                  <span>Delayed: {q.delayed}</span>
                  <span>Completed: {q.completed}</span>
                  <span className="font-semibold text-destructive-text">Failed: {q.failed}</span>
                </div>
                {q.recentFailedJobs.length > 0 && (
                  <div className="space-y-1 border-t pt-2">
                    <p className="font-medium text-destructive-text">Recent Failures:</p>
                    {q.recentFailedJobs.map((f) => (
                      <p key={f.id} className="truncate text-muted-foreground">
                        {f.name}: {f.failedReason}
                      </p>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminNotificationLogsPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useAdminNotificationsQuery(page);

  if (isLoading) return <LoadingSkeleton rows={4} />;
  if (isError || !data) {
    return (
      <ErrorState
        message="Unable to load notification logs."
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Notification Logs</h1>
      <Card>
        <CardContent className="overflow-x-auto p-4">
          {data.items.length === 0 ? (
            <p className="text-xs text-muted-foreground">No notification delivery logs yet.</p>
          ) : (
            <>
              <table className="w-full text-left text-xs">
                <thead className="border-b text-muted-foreground">
                  <tr>
                    <th className="whitespace-nowrap py-2 pr-4">User</th>
                    <th className="whitespace-nowrap py-2 pr-4">Type</th>
                    <th className="whitespace-nowrap py-2 pr-4">Channel</th>
                    <th className="whitespace-nowrap py-2 pr-4">Status</th>
                    <th className="whitespace-nowrap py-2">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.items.map((item) => (
                    <tr key={item.id}>
                      <td className="whitespace-nowrap py-2 pr-4">{item.userEmail}</td>
                      <td className="whitespace-nowrap py-2 pr-4">{item.type}</td>
                      <td className="whitespace-nowrap py-2 pr-4">{item.channel}</td>
                      <td className="whitespace-nowrap py-2 pr-4">
                        <Badge variant={item.status === 'FAILED' ? 'destructive' : 'secondary'}>
                          {item.status}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap py-2">
                        {formatDateTime(item.createdAt, user?.timezone)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Page {data.meta.page} of {Math.max(1, data.meta.totalPages)}
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= Math.max(1, data.meta.totalPages)}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function AdminImportExportJobsPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useAdminImportExportJobsQuery(page);

  if (isLoading) return <LoadingSkeleton rows={4} />;
  if (isError || !data) {
    return (
      <ErrorState
        message="Unable to load import/export jobs."
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Import / Export Monitoring</h1>
      <Card>
        <CardContent className="overflow-x-auto p-4">
          {data.items.length === 0 ? (
            <p className="text-xs text-muted-foreground">No platform import/export jobs yet.</p>
          ) : (
            <>
              <table className="w-full text-left text-xs">
                <thead className="border-b text-muted-foreground">
                  <tr>
                    <th className="whitespace-nowrap py-2 pr-4">User</th>
                    <th className="whitespace-nowrap py-2 pr-4">Type</th>
                    <th className="whitespace-nowrap py-2 pr-4">Status</th>
                    <th className="whitespace-nowrap py-2 pr-4">Created</th>
                    <th className="whitespace-nowrap py-2">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.items.map((job) => (
                    <tr key={job.id}>
                      <td className="whitespace-nowrap py-2 pr-4">{job.userEmail}</td>
                      <td className="whitespace-nowrap py-2 pr-4 font-medium">{job.type}</td>
                      <td className="whitespace-nowrap py-2 pr-4">
                        <Badge variant={job.status === 'FAILED' ? 'destructive' : 'secondary'}>
                          {job.status}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap py-2 pr-4">
                        {formatDateTime(job.createdAt, user?.timezone)}
                      </td>
                      <td className="max-w-xs break-words py-2 font-mono text-[11px] text-muted-foreground">
                        {JSON.stringify(job.resultSummary ?? {})}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Page {data.meta.page} of {Math.max(1, data.meta.totalPages)}
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= Math.max(1, data.meta.totalPages)}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function AdminAuditLogsPage() {
  const { user } = useAuth();
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useAdminAuditLogsQuery({
    action: actionFilter.trim() || undefined,
    page,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold tracking-tight">Audit Logs</h1>
        <Input
          aria-label="Filter audit logs by action"
          placeholder="Filter by action (e.g. AUTH_LOGIN_SUCCESS)"
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 w-full text-xs sm:w-72"
        />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError || !data ? (
        <ErrorState
          message="Unable to load audit logs."
          onRetry={() => {
            void refetch();
          }}
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-4">
            {data.items.length === 0 ? (
              <p className="text-xs text-muted-foreground">No matching audit log entries.</p>
            ) : (
              <>
                <table className="w-full text-left text-xs">
                  <thead className="border-b text-muted-foreground">
                    <tr>
                      <th className="whitespace-nowrap py-2 pr-4">Action</th>
                      <th className="whitespace-nowrap py-2 pr-4">Actor</th>
                      <th className="whitespace-nowrap py-2 pr-4">Entity</th>
                      <th className="whitespace-nowrap py-2 pr-4">IP</th>
                      <th className="whitespace-nowrap py-2">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.items.map((log) => (
                      <tr key={log.id}>
                        <td className="whitespace-nowrap py-2 pr-4 font-medium">{log.action}</td>
                        <td className="whitespace-nowrap py-2 pr-4 text-muted-foreground">
                          {log.actorEmail ?? 'System'}
                        </td>
                        <td className="whitespace-nowrap py-2 pr-4 text-muted-foreground">
                          {log.entityType}
                        </td>
                        <td className="whitespace-nowrap py-2 pr-4 font-mono text-[11px]">
                          {log.ipAddress ?? '—'}
                        </td>
                        <td className="whitespace-nowrap py-2">
                          {formatDateTime(log.createdAt, user?.timezone)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Page {data.meta.page} of {Math.max(1, data.meta.totalPages)}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={page >= Math.max(1, data.meta.totalPages)}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function AdminConfigPage() {
  const { data, isLoading, isError, refetch } = useAdminConfigQuery();
  if (isLoading) return <LoadingSkeleton rows={3} />;
  if (isError || !data) {
    return (
      <ErrorState
        message="Unable to load system configuration."
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">System Configuration</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Registration & Access Defaults</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              Public Registration:{' '}
              <Badge variant="outline">
                {data.publicRegistrationEnabled ? 'Enabled' : 'Disabled'}
              </Badge>
            </p>
            <p>Default Timezone: {data.defaultTimezone}</p>
            <p>Active System Statuses: {data.systemStatusCount}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notification Providers & Reminder Defaults</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              Email Provider:{' '}
              <Badge variant={data.emailConfigured ? 'default' : 'secondary'}>
                {data.emailConfigured ? 'Configured' : 'Not Configured'}
              </Badge>
            </p>
            <p>
              Web Push VAPID:{' '}
              <Badge variant={data.webPushConfigured ? 'default' : 'secondary'}>
                {data.webPushConfigured ? 'Configured' : 'Not Configured'}
              </Badge>
            </p>
            <p className="text-xs text-muted-foreground">
              Follow-up default: {data.defaultReminderSettings.followUpAfterApplyDays}d ·
              No-response: {data.defaultReminderSettings.noResponseDays}d · Interview reminders:{' '}
              {data.defaultReminderSettings.interviewReminderHoursBefore.join('h, ')}h before
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
