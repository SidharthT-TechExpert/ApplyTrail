import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminOverviewPage } from '@/features/admin/AdminOverviewPage';
import {
  AdminAuditLogsPage,
  AdminConfigPage,
  AdminHealthPage,
  AdminImportExportJobsPage,
  AdminNotificationLogsPage,
  AdminQueuesPage,
} from '@/features/admin/AdminSystemViews';
import { AdminUsersPage } from '@/features/admin/AdminUsersPage';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import { ApplicationDetailPage } from '@/features/applications/ApplicationDetailPage';
import { ApplicationsPage } from '@/features/applications/ApplicationsPage';
import { KanbanBoardPage } from '@/features/applications/KanbanBoardPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { ImportExportPage } from '@/features/import-export/ImportExportPage';
import { InterviewsPage } from '@/features/interviews/InterviewsPage';
import { RemindersPage } from '@/features/reminders/RemindersPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { AdminLayout } from '@/layouts/admin-layout/AdminLayout';
import { UserLayout } from '@/layouts/user-layout/UserLayout';
import { AdminRoute, ProtectedRoute, PublicOnlyRoute } from '@/routes/RouteGuards';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<UserLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="applications" element={<ApplicationsPage />} />
          <Route path="applications/:id" element={<ApplicationDetailPage />} />
          <Route path="kanban" element={<KanbanBoardPage />} />
          <Route path="interviews" element={<InterviewsPage />} />
          <Route path="reminders" element={<RemindersPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="import-export" element={<ImportExportPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverviewPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="health" element={<AdminHealthPage />} />
            <Route path="queues" element={<AdminQueuesPage />} />
            <Route path="notifications" element={<AdminNotificationLogsPage />} />
            <Route path="import-export" element={<AdminImportExportJobsPage />} />
            <Route path="audit-logs" element={<AdminAuditLogsPage />} />
            <Route path="config" element={<AdminConfigPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
