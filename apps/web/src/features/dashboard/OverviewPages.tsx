import { DEFAULT_TIMEZONE } from '@jobtrack/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useSystemHealth } from '@/hooks/use-system-health';

export function SystemHealthStatusCard() {
  const { data, isLoading, isError, refetch } = useSystemHealth();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>Platform Connectivity</CardTitle>
          {isLoading ? (
            <Badge variant="outline">Checking</Badge>
          ) : isError ? (
            <Badge variant="destructive">Offline</Badge>
          ) : (
            <Badge variant={data?.status === 'ok' ? 'default' : 'destructive'}>
              {data?.status === 'ok' ? 'Operational' : 'Degraded'}
            </Badge>
          )}
        </div>
        <CardDescription>
          Live PostgreSQL and Redis readiness via /api/v1/health (Timezone: {DEFAULT_TIMEZONE})
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        {isLoading && (
          <div className="space-y-2" aria-label="Checking platform connectivity">
            <div className="h-4 w-48 animate-pulse rounded bg-muted" />
          </div>
        )}
        {isError && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>Unable to reach the JobTrack API server.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </div>
        )}
        {!isLoading && !isError && data && (
          <div className="flex flex-wrap gap-4">
            <span>PostgreSQL: {data.checks.database.status}</span>
            <span>Redis: {data.checks.redis.status}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function WorkspaceOverviewPage() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Personal ATS Workspace</h2>
        <p className="text-sm text-muted-foreground">
          Foundation shell ready for Phase 2 authentication and Phase 3 application tracking.
        </p>
      </div>
      <SystemHealthStatusCard />
    </div>
  );
}

export function AdminOverviewPage() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Admin Control Plane</h2>
        <p className="text-sm text-muted-foreground">
          Protected administration shell ready for role-guarded platform, queue, and audit views.
        </p>
      </div>
      <SystemHealthStatusCard />
    </div>
  );
}

export function PhasePlaceholderPage({ title }: { title: string }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <p className="text-sm text-muted-foreground">
          Scheduled for upcoming implementation phase — routes and layout shell verified.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Module Foundation Ready</CardTitle>
          <CardDescription>
            Navigation, theme parity, and API health integration are active for this route.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
