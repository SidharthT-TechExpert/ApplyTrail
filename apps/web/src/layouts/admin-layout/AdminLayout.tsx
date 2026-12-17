import {
  Activity,
  ArrowLeft,
  Bell,
  FileSpreadsheet,
  LayoutDashboard,
  Layers,
  ScrollText,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppSidebarShell, type NavItemConfig } from '@/components/shared/AppSidebarShell';
import { HeaderUserActions } from '@/components/shared/HeaderUserActions';
import { Badge } from '@/components/ui/badge';

const ADMIN_NAV_ITEMS: readonly NavItemConfig[] = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'User Management', icon: Users },
  { to: '/admin/health', label: 'System Health', icon: Activity },
  { to: '/admin/queues', label: 'Queue Monitoring', icon: Layers },
  { to: '/admin/notifications', label: 'Notification Logs', icon: Bell },
  { to: '/admin/import-export', label: 'Import / Export Jobs', icon: FileSpreadsheet },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
  { to: '/admin/config', label: 'Configuration', icon: Settings },
];

export function AdminLayout() {
  return (
    <AppSidebarShell
      sidebarWidthClass="w-64"
      brandSlot={
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="text-base font-semibold tracking-tight">JobTrack</span>
          <Badge variant="outline">Admin</Badge>
        </div>
      }
      headerTitle="Platform Administration"
      headerActionsSlot={<HeaderUserActions />}
      navAriaLabel="Admin navigation"
      navItems={ADMIN_NAV_ITEMS}
      footerSlot={
        <Link
          to="/"
          className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Workspace</span>
        </Link>
      }
    />
  );
}
