export const queryKeys = {
  system: {
    all: ['system'] as const,
    health: () => [...queryKeys.system.all, 'health'] as const,
  },
  auth: {
    all: ['auth'] as const,
    me: () => [...queryKeys.auth.all, 'me'] as const,
    config: () => [...queryKeys.auth.all, 'config'] as const,
  },
  applications: {
    all: ['applications'] as const,
    list: (filters: Record<string, unknown>) =>
      [...queryKeys.applications.all, 'list', filters] as const,
    detail: (id: string) => [...queryKeys.applications.all, 'detail', id] as const,
    history: (id: string) => [...queryKeys.applications.all, 'history', id] as const,
    savedViews: () => [...queryKeys.applications.all, 'saved-views'] as const,
  },
  statuses: {
    all: ['application-statuses'] as const,
  },
  jobSources: {
    all: ['job-sources'] as const,
  },
  tags: {
    all: ['tags'] as const,
  },
  interviews: {
    all: ['interviews'] as const,
    list: (filters: Record<string, unknown>) =>
      [...queryKeys.interviews.all, 'list', filters] as const,
  },
  reminders: {
    all: ['reminders'] as const,
    list: (filters: Record<string, unknown>) =>
      [...queryKeys.reminders.all, 'list', filters] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    list: (unreadOnly?: boolean) =>
      [...queryKeys.notifications.all, 'list', { unreadOnly: Boolean(unreadOnly) }] as const,
  },
  preferences: {
    me: () => ['preferences', 'me'] as const,
  },
  dashboard: {
    all: ['dashboard'] as const,
    overview: (filters: Record<string, unknown>) =>
      [...queryKeys.dashboard.all, 'overview', filters] as const,
    trends: (filters: Record<string, unknown>) =>
      [...queryKeys.dashboard.all, 'trends', filters] as const,
    funnel: (filters: Record<string, unknown>) =>
      [...queryKeys.dashboard.all, 'funnel', filters] as const,
  },
  analytics: {
    all: ['analytics'] as const,
    overview: (filters: Record<string, unknown>) =>
      [...queryKeys.analytics.all, 'overview', filters] as const,
    sources: (filters: Record<string, unknown>) =>
      [...queryKeys.analytics.all, 'sources', filters] as const,
    statusDuration: (filters: Record<string, unknown>) =>
      [...queryKeys.analytics.all, 'status-duration', filters] as const,
  },
  importExport: {
    all: ['import-export'] as const,
    jobs: (page = 1) => [...queryKeys.importExport.all, 'jobs', page] as const,
  },
  admin: {
    all: ['admin'] as const,
    overview: () => [...queryKeys.admin.all, 'overview'] as const,
    users: (params: Record<string, unknown>) => [...queryKeys.admin.all, 'users', params] as const,
    auditLogs: (params: Record<string, unknown>) =>
      [...queryKeys.admin.all, 'audit-logs', params] as const,
    health: () => [...queryKeys.admin.all, 'health'] as const,
    queues: () => [...queryKeys.admin.all, 'queues'] as const,
    notifications: (page = 1) => [...queryKeys.admin.all, 'notifications', page] as const,
    importExportJobs: (page = 1) => [...queryKeys.admin.all, 'import-export', page] as const,
    config: () => [...queryKeys.admin.all, 'config'] as const,
  },
} as const;
