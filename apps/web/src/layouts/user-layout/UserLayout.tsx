import { UserRole } from '@jobtrack/shared';
import {
  BarChart3,
  Bell,
  Briefcase,
  Calendar,
  Download,
  Kanban,
  LayoutDashboard,
  Settings,
  Shield,
} from 'lucide-react';
import { AppSidebarShell, type NavItemConfig } from '@/components/shared/AppSidebarShell';
import { HeaderUserActions } from '@/components/shared/HeaderUserActions';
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

  const navItems: readonly NavItemConfig[] =
    user?.role === UserRole.ADMIN
      ? [...BASE_USER_NAV_ITEMS, { to: '/admin', label: 'Admin', icon: Shield }]
      : BASE_USER_NAV_ITEMS;

  return (
    <AppSidebarShell
      brandSlot={<span className="text-base font-semibold tracking-tight">JobTrack</span>}
      headerTitle="Application Workspace"
      headerActionsSlot={<HeaderUserActions />}
      navAriaLabel="Workspace navigation"
      navItems={navItems}
    />
  );
}
