export const JOBTRACK_QUEUES = {
  REMINDERS: 'jobtrack-reminders',
  NOTIFICATIONS: 'jobtrack-notifications',
  MAINTENANCE: 'jobtrack-maintenance',
} as const;

export const DEFAULT_BULLMQ_JOB_OPTIONS = {
  attempts: 5,
  backoff: {
    type: 'exponential' as const,
    delay: 5000,
  },
  removeOnComplete: 500,
  removeOnFail: 1000,
};
