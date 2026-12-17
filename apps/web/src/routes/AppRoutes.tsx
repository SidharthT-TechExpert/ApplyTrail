import { Navigate, Route, Routes } from 'react-router-dom';
import {
  AdminOverviewPage,
  PhasePlaceholderPage,
  WorkspaceOverviewPage,
} from '@/features/dashboard/OverviewPages';
import { AdminLayout } from '@/layouts/admin-layout/AdminLayout';
import { UserLayout } from '@/layouts/user-layout/UserLayout';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<UserLayout />}>
        <Route index element={<WorkspaceOverviewPage />} />
        <Route path="applications" element={<PhasePlaceholderPage title="Applications" />} />
        <Route path="kanban" element={<PhasePlaceholderPage title="Kanban Board" />} />
        <Route path="interviews" element={<PhasePlaceholderPage title="Interviews" />} />
        <Route path="reminders" element={<PhasePlaceholderPage title="Follow-ups" />} />
        <Route path="analytics" element={<PhasePlaceholderPage title="Analytics" />} />
        <Route path="import-export" element={<PhasePlaceholderPage title="Import / Export" />} />
        <Route path="settings" element={<PhasePlaceholderPage title="Settings" />} />
      </Route>

      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminOverviewPage />} />
        <Route path="users" element={<PhasePlaceholderPage title="User Management" />} />
        <Route path="health" element={<PhasePlaceholderPage title="System Health" />} />
        <Route path="queues" element={<PhasePlaceholderPage title="Queue Monitoring" />} />
        <Route path="notifications" element={<PhasePlaceholderPage title="Notification Logs" />} />
        <Route
          path="import-export"
          element={<PhasePlaceholderPage title="Import / Export Jobs" />}
        />
        <Route path="audit-logs" element={<PhasePlaceholderPage title="Audit Logs" />} />
        <Route path="config" element={<PhasePlaceholderPage title="Configuration" />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
