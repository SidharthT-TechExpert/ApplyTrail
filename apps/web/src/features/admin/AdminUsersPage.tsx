import { AccountStatus, type AdminUserListItem } from '@jobtrack/shared';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { SearchInput } from '@/components/shared/SearchInput';
import { ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useAdminUsersQuery, useUpdateAdminUserStatusMutation } from '@/hooks/use-admin';
import { useAuth } from '@/hooks/use-auth';
import { useIsMobile } from '@/hooks/use-media-query';
import { ApiClientError } from '@/lib/api-client';
import { formatDateOnly } from '@/lib/date-utils';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AccountStatus | ''>('');
  const [page, setPage] = useState(1);
  const [pendingAction, setPendingAction] = useState<{
    target: AdminUserListItem;
    nextStatus: AccountStatus;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const usersQuery = useAdminUsersQuery({
    q: search || undefined,
    accountStatus: statusFilter || undefined,
    page,
  });
  const updateStatus = useUpdateAdminUserStatusMutation();

  const items = usersQuery.data?.items ?? [];
  const meta = usersQuery.data?.meta;

  const handleConfirm = async () => {
    if (!pendingAction) return;
    setActionError(null);
    try {
      await updateStatus.mutateAsync({
        id: pendingAction.target.id,
        accountStatus: pendingAction.nextStatus,
      });
      setPendingAction(null);
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to update user status.');
      setPendingAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">User Management</h1>
        <p className="text-sm text-muted-foreground">
          SaaS-ready account governance and usage statistics without accessing private application
          notes.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="w-full sm:w-72">
          <SearchInput
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search accounts by email..."
            ariaLabel="Search users by email"
          />
        </div>
        <Select
          aria-label="Filter users by account status"
          wrapperClassName="w-full sm:w-48"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as AccountStatus | '');
            setPage(1);
          }}
        >
          <option value="">All Statuses</option>
          {Object.values(AccountStatus).map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </Select>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-text"
        >
          {actionError}
        </div>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Accounts ({meta?.total ?? 0})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {usersQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : usersQuery.isError ? (
            <ErrorState
              message="Unable to load user accounts."
              onRetry={() => {
                void usersQuery.refetch();
              }}
            />
          ) : items.length === 0 ? (
            <p className="text-xs text-muted-foreground">No matching user accounts.</p>
          ) : (
            <>
              {isMobile ? (
                <div className="space-y-3">
                  {items.map((account) => {
                    const isSelf = account.id === currentUser?.id;
                    return (
                      <div
                        key={account.id}
                        className="space-y-2.5 rounded-xl border bg-muted/20 p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="break-all font-semibold text-foreground">
                            {account.email}
                          </span>
                          <Badge variant="outline">{account.role}</Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              account.accountStatus === AccountStatus.ACTIVE
                                ? 'default'
                                : account.accountStatus === AccountStatus.SUSPENDED
                                  ? 'destructive'
                                  : 'secondary'
                            }
                          >
                            {account.accountStatus}
                          </Badge>
                          <span className="text-muted-foreground">
                            {account.usage.applicationsCount} apps · {account.usage.interviewsCount}{' '}
                            interviews
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 border-t pt-2">
                          <span className="text-muted-foreground">
                            Created {formatDateOnly(account.createdAt, currentUser?.timezone)}
                          </span>
                          {account.accountStatus !== AccountStatus.ACTIVE && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setPendingAction({
                                  target: account,
                                  nextStatus: AccountStatus.ACTIVE,
                                })
                              }
                            >
                              Activate
                            </Button>
                          )}
                          {account.accountStatus === AccountStatus.ACTIVE && !isSelf && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setPendingAction({
                                  target: account,
                                  nextStatus: AccountStatus.SUSPENDED,
                                })
                              }
                            >
                              Suspend
                            </Button>
                          )}
                          {isSelf && <span className="text-muted-foreground">Current Owner</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b text-muted-foreground">
                    <tr>
                      <th className="whitespace-nowrap py-2 pr-4 font-medium">Email</th>
                      <th className="whitespace-nowrap py-2 pr-4 font-medium">Role</th>
                      <th className="whitespace-nowrap py-2 pr-4 font-medium">Status</th>
                      <th className="whitespace-nowrap py-2 pr-4 font-medium">Usage</th>
                      <th className="whitespace-nowrap py-2 pr-4 font-medium">Created</th>
                      <th className="whitespace-nowrap py-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {items.map((account) => {
                      const isSelf = account.id === currentUser?.id;
                      return (
                        <tr key={account.id}>
                          <td className="whitespace-nowrap py-2.5 pr-4 font-medium">
                            {account.email}
                          </td>
                          <td className="whitespace-nowrap py-2.5 pr-4">
                            <Badge variant="outline">{account.role}</Badge>
                          </td>
                          <td className="whitespace-nowrap py-2.5 pr-4">
                            <Badge
                              variant={
                                account.accountStatus === AccountStatus.ACTIVE
                                  ? 'default'
                                  : account.accountStatus === AccountStatus.SUSPENDED
                                    ? 'destructive'
                                    : 'secondary'
                              }
                            >
                              {account.accountStatus}
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap py-2.5 pr-4 text-muted-foreground">
                            {account.usage.applicationsCount} apps · {account.usage.interviewsCount}{' '}
                            interviews
                          </td>
                          <td className="whitespace-nowrap py-2.5 pr-4">
                            {formatDateOnly(account.createdAt, currentUser?.timezone)}
                          </td>
                          <td className="whitespace-nowrap py-2.5">
                            <div className="flex items-center gap-1.5">
                              {account.accountStatus !== AccountStatus.ACTIVE && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setPendingAction({
                                      target: account,
                                      nextStatus: AccountStatus.ACTIVE,
                                    })
                                  }
                                >
                                  Activate
                                </Button>
                              )}
                              {account.accountStatus === AccountStatus.ACTIVE && !isSelf && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setPendingAction({
                                      target: account,
                                      nextStatus: AccountStatus.SUSPENDED,
                                    })
                                  }
                                >
                                  Suspend
                                </Button>
                              )}
                              {isSelf && (
                                <span className="text-muted-foreground">Current Owner</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {meta && (
                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Page {meta.page} of {Math.max(1, meta.totalPages)}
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
                      disabled={page >= Math.max(1, meta.totalPages)}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={`Change status to ${pendingAction?.nextStatus ?? ''}?`}
        description={`Update account status for ${pendingAction?.target.email ?? ''}? Suspending revokes active sessions immediately.`}
        confirmLabel="Confirm Status Change"
        destructive={pendingAction?.nextStatus !== AccountStatus.ACTIVE}
        isLoading={updateStatus.isPending}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => {
          void handleConfirm();
        }}
      />
    </div>
  );
}
