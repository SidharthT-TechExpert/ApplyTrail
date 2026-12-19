import { UserRole } from '@jobtrack/shared';
import {
  BarChart3,
  Bell,
  Briefcase,
  Calendar,
  Download,
  Kanban,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  Settings,
  Shield,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApplyTrailLogo } from '@/components/shared/ApplyTrailLogo';
import { AppSidebarShell, type NavItemConfig } from '@/components/shared/AppSidebarShell';
import { HeaderUserActions } from '@/components/shared/HeaderUserActions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApplicationFormModal } from '@/features/applications/ApplicationFormModal';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { useAuth, useLogout } from '@/hooks/use-auth';
import { getUserDisplayName, getUserInitials } from '@/lib/utils';

const BASE_USER_NAV_ITEMS: readonly NavItemConfig[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/applications', label: 'Applications', icon: Briefcase },
  { to: '/kanban', label: 'Status Pipeline', icon: Kanban },
  { to: '/interviews', label: 'Interviews', icon: Calendar },
  { to: '/reminders', label: 'Follow-ups', icon: Bell },
  { to: '/analytics', label: 'Reports', icon: BarChart3 },
  { to: '/import-export', label: 'Import / Export', icon: Download },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function UserLayout() {
  const { user } = useAuth();
  const logoutMutation = useLogout();
  const navigate = useNavigate();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');

  const navItems: readonly NavItemConfig[] =
    user?.role === UserRole.ADMIN
      ? [...BASE_USER_NAV_ITEMS, { to: '/admin', label: 'Admin', icon: Shield }]
      : BASE_USER_NAV_ITEMS;

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = globalQuery.trim();
    navigate(trimmed ? `/applications?q=${encodeURIComponent(trimmed)}` : '/applications');
  };

  const handleSidebarLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
      navigate('/login', { replace: true });
    } catch {
      // Session remains active if logout call fails.
    }
  };

  return (
    <>
      <AppSidebarShell
        brandSlot={<ApplyTrailLogo size="md" />}
        headerTitle="Application Workspace"
        headerActionsSlot={
          <div className="flex items-center gap-1.5 sm:gap-2">
            <form onSubmit={handleGlobalSearch} className="relative hidden lg:block">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search applications..."
                aria-label="Global application search"
                className="h-9 w-52 rounded-lg pl-8 text-xs"
              />
            </form>
            <Button
              type="button"
              size="sm"
              className="rounded-lg px-2.5 shadow-sm sm:px-3"
              aria-label="Quick add application"
              onClick={() => setQuickAddOpen(true)}
            >
              <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Add Application</span>
            </Button>
            <NotificationBell />
            <HeaderUserActions />
          </div>
        }
        navAriaLabel="Workspace navigation"
        navItems={navItems}
        footerSlot={
          user ? (
            <div className="flex items-center justify-between gap-2.5">
              <Link
                to="/settings"
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                  {getUserInitials(user.fullName, user.email)}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {getUserDisplayName(user.fullName, user.email)}
                  </p>
                  <span className="mt-0.5 inline-flex rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium text-accent-foreground">
                    {user.role === UserRole.ADMIN ? 'Owner Workspace' : 'Personal'}
                  </span>
                </div>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                aria-label="Sign out from sidebar"
                disabled={logoutMutation.isPending}
                onClick={() => void handleSidebarLogout()}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          ) : undefined
        }
      />
      {quickAddOpen && (
        <ApplicationFormModal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
      )}
    </>
  );
}
