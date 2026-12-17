export const queryKeys = {
  system: {
    all: ['system'] as const,
    health: () => [...queryKeys.system.all, 'health'] as const,
  },
  auth: {
    all: ['auth'] as const,
    me: () => [...queryKeys.auth.all, 'me'] as const,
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
} as const;
