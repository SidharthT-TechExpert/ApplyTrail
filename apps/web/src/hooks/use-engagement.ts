import type {
  CreateInterviewRequest,
  CreateReminderRequest,
  PushSubscriptionRequest,
  SnoozeReminderRequest,
  UpdateInterviewRequest,
  UpdateReminderRequest,
  UpdateUserPreferencesRequest,
} from '@jobtrack/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import {
  completeReminder,
  createInterview,
  createReminder,
  deleteInterview,
  deleteReminder,
  getUserPreferences,
  getVapidPublicKey,
  type InterviewsQueryParams,
  listInterviews,
  listNotifications,
  listReminders,
  markAllNotificationsRead,
  markNotificationRead,
  registerPushSubscription,
  type RemindersQueryParams,
  snoozeReminder,
  updateInterview,
  updateReminder,
  updateUserPreferences,
} from '@/services/engagement.service';

export function useInterviewsQuery(
  params: InterviewsQueryParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: queryKeys.interviews.list(params as Record<string, unknown>),
    queryFn: () => listInterviews(params),
    enabled: options?.enabled ?? true,
  });
}

export function useCreateInterviewMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateInterviewRequest) => createInterview(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.interviews.all });
      void qc.invalidateQueries({ queryKey: queryKeys.reminders.all });
      void qc.invalidateQueries({ queryKey: queryKeys.applications.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void qc.invalidateQueries({ queryKey: queryKeys.analytics.all });
    },
  });
}

export function useUpdateInterviewMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateInterviewRequest }) =>
      updateInterview(id, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.interviews.all });
      void qc.invalidateQueries({ queryKey: queryKeys.reminders.all });
      void qc.invalidateQueries({ queryKey: queryKeys.applications.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void qc.invalidateQueries({ queryKey: queryKeys.analytics.all });
    },
  });
}

export function useDeleteInterviewMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteInterview(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.interviews.all });
      void qc.invalidateQueries({ queryKey: queryKeys.reminders.all });
      void qc.invalidateQueries({ queryKey: queryKeys.applications.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void qc.invalidateQueries({ queryKey: queryKeys.analytics.all });
    },
  });
}

export function useRemindersQuery(
  params: RemindersQueryParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: queryKeys.reminders.list(params as Record<string, unknown>),
    queryFn: () => listReminders(params),
    enabled: options?.enabled ?? true,
  });
}

export function useCreateReminderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateReminderRequest) => createReminder(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.reminders.all });
      void qc.invalidateQueries({ queryKey: queryKeys.applications.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useUpdateReminderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateReminderRequest }) =>
      updateReminder(id, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.reminders.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useCompleteReminderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => completeReminder(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.reminders.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useSnoozeReminderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: SnoozeReminderRequest }) =>
      snoozeReminder(id, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.reminders.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useDeleteReminderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteReminder(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.reminders.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useNotificationsQuery(unreadOnly = false) {
  return useQuery({
    queryKey: queryKeys.notifications.list(unreadOnly),
    queryFn: () => listNotifications(unreadOnly),
    refetchInterval: 30_000,
  });
}

export function useMarkNotificationReadMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}

export function useRegisterPushSubscriptionMutation() {
  return useMutation({
    mutationFn: (payload: PushSubscriptionRequest) => registerPushSubscription(payload),
  });
}

export function useFetchVapidPublicKeyMutation() {
  return useMutation({
    mutationFn: () => getVapidPublicKey(),
  });
}

export function useUserPreferencesQuery() {
  return useQuery({
    queryKey: queryKeys.preferences.me(),
    queryFn: () => getUserPreferences(),
  });
}

export function useUpdateUserPreferencesMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateUserPreferencesRequest) => updateUserPreferences(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.preferences.me() });
      void qc.invalidateQueries({ queryKey: queryKeys.auth.me() });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void qc.invalidateQueries({ queryKey: queryKeys.analytics.all });
    },
  });
}
