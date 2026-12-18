import { UserRole } from '@jobtrack/shared';
import {
  BarChart3,
  Bell,
  Briefcase,
  Calendar,
  Download,
  Kanban,
  LayoutDashboard,
  Plus,
  Settings,
  Shield,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppSidebarShell, type NavItemConfig } from '@/components/shared/AppSidebarShell';
import { HeaderUserActions } from '@/components/shared/HeaderUserActions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApplicationFormModal } from '@/features/applications/ApplicationFormModal';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { useAuth } from '@/hooks/use-auth';

const BASE_USER_NAV_ITEMS: readonly NavItemConfig[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/applications', label: 'Applications', icon: Briefcase },
  { to: '/kanban', label: 'Kanban Board', icon: Kanban },
  { to: '/interviews', label: 'Interviews', icon: Calendar },
  { to: '/reminders', label: 'Follow-ups', icon: Bell },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/import-export', label: 'Import / Export', icon: Download },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function UserLayout() {
  const { user } = useAuth();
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

  return (
    <>
      <AppSidebarShell
        brandSlot={<span className="text-base font-semibold tracking-tight">JobTrack</span>}
        headerTitle="Application Workspace"
        headerActionsSlot={
          <div className="flex items-center gap-2">
            <form onSubmit={handleGlobalSearch} className="hidden lg:block">
              <Input
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Quick search jobs..."
                aria-label="Global application search"
                className="h-8 w-48 text-xs"
              />
            </form>
            <Button
              type="button"
              size="sm"
              aria-label="Quick add application"
              onClick={() => setQuickAddOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Quick Add</span>
            </Button>
            <NotificationBell />
            <HeaderUserActions />
          </div>
        }
        navAriaLabel="Workspace navigation"
        navItems={navItems}
      />
      {quickAddOpen && (
        <ApplicationFormModal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
      )}
    </>
  );
}
