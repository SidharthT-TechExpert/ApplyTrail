import type {
  InterviewOutcome,
  InterviewType,
  NotificationChannel,
  NotificationStatus,
  ReminderStatus,
  ReminderType,
} from '../constants/enums.js';

export interface InterviewItem {
  id: string;
  applicationId: string;
  companyName: string;
  jobTitle: string;
  roundName: string;
  interviewType: InterviewType;
  scheduledAt: string;
  durationMinutes: number;
  timezone: string;
  meetingUrl: string | null;
  interviewerName: string | null;
  interviewerDetails: string | null;
  preparationNotes: string | null;
  questionsToPrepare: string | null;
  outcome: InterviewOutcome;
  feedback: string | null;
  followUpNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInterviewRequest {
  applicationId: string;
  roundName: string;
  interviewType: InterviewType;
  scheduledAt: string;
  durationMinutes?: number;
  timezone?: string;
  meetingUrl?: string;
  interviewerName?: string;
  interviewerDetails?: string;
  preparationNotes?: string;
  questionsToPrepare?: string;
  outcome?: InterviewOutcome;
  feedback?: string;
  followUpNotes?: string;
}

export type UpdateInterviewRequest = Partial<Omit<CreateInterviewRequest, 'applicationId'>>;

export interface ReminderItem {
  id: string;
  applicationId: string;
  interviewId: string | null;
  companyName: string;
  jobTitle: string;
  type: ReminderType;
  title: string;
  message: string | null;
  dueAt: string;
  status: ReminderStatus;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReminderRequest {
  applicationId: string;
  interviewId?: string;
  type: ReminderType;
  title: string;
  message?: string;
  dueAt: string;
}

export type UpdateReminderRequest = Partial<
  Pick<CreateReminderRequest, 'title' | 'message' | 'dueAt' | 'type'>
> & {
  status?: ReminderStatus;
};

export interface SnoozeReminderRequest {
  dueAt: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPreferencesConfig {
  inApp: boolean;
  email: boolean;
  browserPush: boolean;
  followUpAfterApplyDays: number;
  noResponseDays: number;
  interviewReminderHoursBefore: number[];
}

export interface UserPreferencesResponse {
  defaultReminderDays: number;
  timezone: string;
  notificationPreferences: NotificationPreferencesConfig;
  dashboardPreferences: Record<string, unknown>;
}

export interface UpdateUserPreferencesRequest {
  defaultReminderDays?: number;
  timezone?: string;
  notificationPreferences?: Partial<NotificationPreferencesConfig>;
}

export interface PushSubscriptionRequest {
  endpoint: string;
  publicKey: string;
  authKey: string;
}
