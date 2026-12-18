import type {
  CreateApplicationRequest,
  UpdateApplicationRequest,
  UpdateApplicationStatusRequest,
} from '@jobtrack/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import {
  type ApplicationsQueryParams,
  archiveApplication,
  checkDuplicateApplications,
  createApplication,
  createSavedView,
  deleteApplication,
  deleteSavedView,
  extractJobUrl,
  getApplicationById,
  listApplications,
  listJobSources,
  listSavedViews,
  listStatuses,
  listTags,
  restoreApplication,
  trashApplication,
  updateApplication,
  updateApplicationStatus,
} from '@/services/applications.service';

export function useApplicationsList(params: ApplicationsQueryParams) {
  return useQuery({
    queryKey: queryKeys.applications.list(params as Record<string, unknown>),
    queryFn: () => listApplications(params),
    placeholderData: keepPreviousData,
  });
}

export function useApplicationDetail(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.applications.detail(id ?? ''),
    queryFn: () => getApplicationById(id!),
    enabled: Boolean(id),
  });
}

export function useApplicationStatuses() {
  return useQuery({
    queryKey: queryKeys.statuses.all,
    queryFn: listStatuses,
    staleTime: 5 * 60_000,
  });
}

export function useJobSources() {
  return useQuery({
    queryKey: queryKeys.jobSources.all,
    queryFn: listJobSources,
    staleTime: 5 * 60_000,
  });
}

export function useTags() {
  return useQuery({
    queryKey: queryKeys.tags.all,
    queryFn: listTags,
    staleTime: 5 * 60_000,
  });
}

export function useSavedViews() {
  return useQuery({
    queryKey: queryKeys.applications.savedViews(),
    queryFn: listSavedViews,
  });
}

export function useApplicationMutations() {
  const qc = useQueryClient();

  const invalidateApps = (id?: string) => {
    void qc.invalidateQueries({ queryKey: queryKeys.applications.all });
    void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    void qc.invalidateQueries({ queryKey: queryKeys.analytics.all });
    if (id) {
      void qc.invalidateQueries({ queryKey: queryKeys.applications.detail(id) });
      void qc.invalidateQueries({ queryKey: queryKeys.applications.history(id) });
    }
  };

  return {
    create: useMutation({
      mutationFn: (payload: CreateApplicationRequest) => createApplication(payload),
      onSuccess: () => invalidateApps(),
    }),
    update: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: UpdateApplicationRequest }) =>
        updateApplication(id, payload),
      onSuccess: (_, vars) => invalidateApps(vars.id),
    }),
    updateStatus: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: UpdateApplicationStatusRequest }) =>
        updateApplicationStatus(id, payload),
      onSuccess: (_, vars) => invalidateApps(vars.id),
    }),
    archive: useMutation({
      mutationFn: (id: string) => archiveApplication(id),
      onSuccess: (_, id) => invalidateApps(id),
    }),
    restore: useMutation({
      mutationFn: (id: string) => restoreApplication(id),
      onSuccess: (_, id) => invalidateApps(id),
    }),
    trash: useMutation({
      mutationFn: (id: string) => trashApplication(id),
      onSuccess: (_, id) => invalidateApps(id),
    }),
    remove: useMutation({
      mutationFn: (id: string) => deleteApplication(id),
      onSuccess: () => invalidateApps(),
    }),
    saveView: useMutation({
      mutationFn: (payload: { name: string; filters: Record<string, string> }) =>
        createSavedView(payload),
      onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.applications.savedViews() }),
    }),
    deleteView: useMutation({
      mutationFn: (viewId: string) => deleteSavedView(viewId),
      onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.applications.savedViews() }),
    }),
    extractUrl: useMutation({
      mutationFn: (url: string) => extractJobUrl(url),
    }),
    checkDuplicates: useMutation({
      mutationFn: (payload: { companyName: string; jobTitle: string; jobUrl?: string }) =>
        checkDuplicateApplications(payload),
    }),
  };
}
