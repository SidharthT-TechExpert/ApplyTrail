import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { useAdminOverviewQuery } from '@/hooks/use-admin';
import { useAuth } from '@/hooks/use-auth';
import { formatDateTime } from '@/lib/date-utils';

export function AdminOverviewPage() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useAdminOverviewQuery();

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (isError || !data) {
    return (
      <ErrorState
        message="Unable to load platform administration overview."
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Admin Control Plane</h1>
        <p className="text-sm text-muted-foreground">
          Platform operational health, user readiness, BullMQ queue depth, and audit logs. Private
          user job notes remain isolated.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Users</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{data.users.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Active Users</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{data.users.active}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Suspended Users</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{data.users.suspended}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Pending Jobs</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{data.queues.pendingJobs}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Failed Jobs</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-destructive-text">
              {data.queues.failedJobs}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Notifications Sent</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{data.notifications.sent}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Platform Health</CardTitle>
              <Badge variant={data.health.status === 'ok' ? 'default' : 'destructive'}>
                {data.health.status === 'ok' ? 'Operational' : 'Degraded'}
              </Badge>
            </div>
            <CardDescription>Live PostgreSQL and Redis infrastructure readiness</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-4 text-sm text-muted-foreground">
            <span>
              PostgreSQL:{' '}
              <strong className="text-foreground">{data.health.checks.database.status}</strong>
            </span>
            <span>
              Redis: <strong className="text-foreground">{data.health.checks.redis.status}</strong>
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Notification Delivery Summary</CardTitle>
            <CardDescription>Cross-channel delivery outcome counts</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-4 text-sm text-muted-foreground">
            <span>Total: {data.notifications.total}</span>
            <span>Sent: {data.notifications.sent}</span>
            <span>Pending: {data.notifications.pending}</span>
            <span className="text-destructive-text">Failed: {data.notifications.failed}</span>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Recent Administrative Activities</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {data.recentAuditLogs.length === 0 ? (
            <p className="text-xs text-muted-foreground">No audit entries recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b text-muted-foreground">
                <tr>
                  <th className="whitespace-nowrap py-2 pr-4 font-medium">Action</th>
                  <th className="whitespace-nowrap py-2 pr-4 font-medium">Actor</th>
                  <th className="whitespace-nowrap py-2 pr-4 font-medium">Entity</th>
                  <th className="whitespace-nowrap py-2 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.recentAuditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap py-2 pr-4 font-medium">{log.action}</td>
                    <td className="whitespace-nowrap py-2 pr-4 text-muted-foreground">
                      {log.actorEmail ?? 'System'}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-4 text-muted-foreground">
                      {log.entityType}
                    </td>
                    <td className="whitespace-nowrap py-2">
                      {formatDateTime(log.createdAt, user?.timezone)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
