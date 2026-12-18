import { Navigate, Route, Routes } from 'react-router-dom';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import { ApplicationDetailPage } from '@/features/applications/ApplicationDetailPage';
import { ApplicationsPage } from '@/features/applications/ApplicationsPage';
import { KanbanBoardPage } from '@/features/applications/KanbanBoardPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { AdminOverviewPage, PhasePlaceholderPage } from '@/features/dashboard/OverviewPages';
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
            <Route path="users" element={<PhasePlaceholderPage title="User Management" />} />
            <Route path="health" element={<PhasePlaceholderPage title="System Health" />} />
            <Route path="queues" element={<PhasePlaceholderPage title="Queue Monitoring" />} />
            <Route
              path="notifications"
              element={<PhasePlaceholderPage title="Notification Logs" />}
            />
            <Route
              path="import-export"
              element={<PhasePlaceholderPage title="Import / Export Jobs" />}
            />
            <Route path="audit-logs" element={<PhasePlaceholderPage title="Audit Logs" />} />
            <Route path="config" element={<PhasePlaceholderPage title="Configuration" />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
