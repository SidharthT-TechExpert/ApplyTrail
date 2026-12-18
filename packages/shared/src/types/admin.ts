import type {
  AccountStatus,
  ImportExportStatus,
  ImportExportType,
  NotificationChannel,
  NotificationStatus,
  UserRole,
} from '../constants/enums.js';
import type { HealthStatusResponse } from './common.js';

export interface AdminUserListItem {
  id: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
  timezone: string;
  createdAt: string;
  updatedAt: string;
  usage: {
    applicationsCount: number;
    interviewsCount: number;
    remindersCount: number;
  };
}

export interface AdminAuditLogItem {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  outcome: string | null;
  ipAddress: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminQueueSummaryItem {
  name: string;
  waiting: number;
  active: number;
  delayed: number;
  completed: number;
  failed: number;
  recentFailedJobs: Array<{
    id: string;
    name: string;
    failedReason: string;
    attemptsMade: number;
    timestamp: string | null;
  }>;
}

export interface AdminNotificationLogItem {
  id: string;
  userId: string;
  userEmail: string;
  type: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  readAt: string | null;
  createdAt: string;
}

export interface AdminImportExportJobItem {
  id: string;
  userId: string;
  userEmail: string;
  type: ImportExportType;
  status: ImportExportStatus;
  resultSummary: Record<string, unknown> | null;
  errorSummary: Record<string, unknown> | null;
  createdAt: string;
  completedAt: string | null;
}

export interface AdminOverviewResponse {
  users: {
    total: number;
    active: number;
    inactive: number;
    suspended: number;
  };
  health: HealthStatusResponse;
  queues: {
    pendingJobs: number;
    failedJobs: number;
  };
  notifications: {
    total: number;
    sent: number;
    failed: number;
    pending: number;
  };
  recentAuditLogs: AdminAuditLogItem[];
}

export interface AdminSystemConfigResponse {
  publicRegistrationEnabled: boolean;
  defaultTimezone: string;
  defaultReminderSettings: {
    followUpAfterApplyDays: number;
    noResponseDays: number;
    interviewReminderHoursBefore: number[];
  };
  systemStatusCount: number;
  defaultJobSourceNames: string[];
  emailConfigured: boolean;
  webPushConfigured: boolean;
}
