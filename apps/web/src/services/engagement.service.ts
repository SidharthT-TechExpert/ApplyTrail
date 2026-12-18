import type {
  CreateInterviewRequest,
  CreateReminderRequest,
  InterviewItem,
  NotificationItem,
  PushSubscriptionRequest,
  ReminderItem,
  SnoozeReminderRequest,
  UpdateInterviewRequest,
  UpdateReminderRequest,
  UpdateUserPreferencesRequest,
  UserPreferencesResponse,
} from '@jobtrack/shared';
import { apiClient } from '@/lib/api-client';

export interface InterviewsQueryParams {
  applicationId?: string;
  from?: string;
  to?: string;
  outcome?: string;
}

export function listInterviews(params: InterviewsQueryParams = {}): Promise<InterviewItem[]> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v) qs.set(k, v);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiClient<InterviewItem[]>(`/interviews${suffix}`);
}

export function createInterview(payload: CreateInterviewRequest): Promise<InterviewItem> {
  return apiClient<InterviewItem>('/interviews', { method: 'POST', body: payload });
}

export function updateInterview(
  id: string,
  payload: UpdateInterviewRequest,
): Promise<InterviewItem> {
  return apiClient<InterviewItem>(`/interviews/${id}`, { method: 'PATCH', body: payload });
}

export function deleteInterview(id: string): Promise<void> {
  return apiClient<void>(`/interviews/${id}`, { method: 'DELETE' });
}

export interface RemindersQueryParams {
  applicationId?: string;
  status?: string;
}

export function listReminders(params: RemindersQueryParams = {}): Promise<ReminderItem[]> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v) qs.set(k, v);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiClient<ReminderItem[]>(`/reminders${suffix}`);
}

export function createReminder(payload: CreateReminderRequest): Promise<ReminderItem> {
  return apiClient<ReminderItem>('/reminders', { method: 'POST', body: payload });
}

export function updateReminder(id: string, payload: UpdateReminderRequest): Promise<ReminderItem> {
  return apiClient<ReminderItem>(`/reminders/${id}`, { method: 'PATCH', body: payload });
}

export function completeReminder(id: string): Promise<ReminderItem> {
  return apiClient<ReminderItem>(`/reminders/${id}/complete`, { method: 'POST' });
}

export function snoozeReminder(id: string, payload: SnoozeReminderRequest): Promise<ReminderItem> {
  return apiClient<ReminderItem>(`/reminders/${id}/snooze`, { method: 'POST', body: payload });
}

export function deleteReminder(id: string): Promise<void> {
  return apiClient<void>(`/reminders/${id}`, { method: 'DELETE' });
}

export function listNotifications(
  unreadOnly = false,
): Promise<{ items: NotificationItem[]; unreadCount: number }> {
  return apiClient<{ items: NotificationItem[]; unreadCount: number }>(
    `/notifications?unreadOnly=${unreadOnly ? 'true' : 'false'}`,
  );
}

export function markNotificationRead(id: string): Promise<NotificationItem> {
  return apiClient<NotificationItem>(`/notifications/${id}/read`, { method: 'PATCH' });
}

export function markAllNotificationsRead(): Promise<{ updatedCount: number }> {
  return apiClient<{ updatedCount: number }>('/notifications/read-all', { method: 'POST' });
}

export function getVapidPublicKey(): Promise<{ publicKey: string | null }> {
  return apiClient<{ publicKey: string | null }>('/notifications/push-public-key');
}

export function registerPushSubscription(
  payload: PushSubscriptionRequest,
): Promise<{ id: string; endpoint: string }> {
  return apiClient<{ id: string; endpoint: string }>('/notifications/push-subscriptions', {
    method: 'POST',
    body: payload,
  });
}

export function getUserPreferences(): Promise<UserPreferencesResponse> {
  return apiClient<UserPreferencesResponse>('/users/me/preferences');
}

export function updateUserPreferences(
  payload: UpdateUserPreferencesRequest,
): Promise<UserPreferencesResponse> {
  return apiClient<UserPreferencesResponse>('/users/me/preferences', {
    method: 'PATCH',
    body: payload,
  });
}
