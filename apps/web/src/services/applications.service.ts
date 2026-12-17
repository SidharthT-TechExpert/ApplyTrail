import type {
  ApplicationDetail,
  ApplicationDuplicateMatch,
  ApplicationListItem,
  ApplicationStatusSummary,
  CreateApplicationRequest,
  ExtractJobUrlResponse,
  JobSourceSummary,
  PaginatedResponse,
  SavedApplicationView,
  StatusHistoryItem,
  TagSummary,
  UpdateApplicationRequest,
  UpdateApplicationStatusRequest,
} from '@jobtrack/shared';
import { apiClient } from '@/lib/api-client';

export interface ApplicationsQueryParams {
  q?: string;
  statusId?: string;
  statusCategory?: string;
  jobSourceId?: string;
  workMode?: string;
  employmentType?: string;
  priority?: string;
  tagId?: string;
  archiveState?: 'active' | 'archived' | 'trashed' | 'all';
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export function listApplications(
  params: ApplicationsQueryParams = {},
): Promise<PaginatedResponse<ApplicationListItem>> {
  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      search.set(key, String(val));
    }
  }
  const qs = search.toString();
  return apiClient<PaginatedResponse<ApplicationListItem>>(`/applications${qs ? `?${qs}` : ''}`);
}

export function getApplicationById(id: string): Promise<ApplicationDetail> {
  return apiClient<ApplicationDetail>(`/applications/${id}`);
}

export function getApplicationHistory(id: string): Promise<StatusHistoryItem[]> {
  return apiClient<StatusHistoryItem[]>(`/applications/${id}/history`);
}

export function extractJobUrl(url: string): Promise<ExtractJobUrlResponse> {
  return apiClient<ExtractJobUrlResponse>('/applications/extract', {
    method: 'POST',
    body: { url },
  });
}

export function checkDuplicateApplications(payload: {
  companyName: string;
  jobTitle: string;
  jobUrl?: string;
}): Promise<ApplicationDuplicateMatch[]> {
  return apiClient<ApplicationDuplicateMatch[]>('/applications/duplicates', {
    method: 'POST',
    body: payload,
  });
}

export function createApplication(payload: CreateApplicationRequest): Promise<ApplicationDetail> {
  return apiClient<ApplicationDetail>('/applications', {
    method: 'POST',
    body: payload,
  });
}

export function updateApplication(
  id: string,
  payload: UpdateApplicationRequest,
): Promise<ApplicationDetail> {
  return apiClient<ApplicationDetail>(`/applications/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function updateApplicationStatus(
  id: string,
  payload: UpdateApplicationStatusRequest,
): Promise<ApplicationDetail> {
  return apiClient<ApplicationDetail>(`/applications/${id}/status`, {
    method: 'PATCH',
    body: payload,
  });
}

export function archiveApplication(id: string): Promise<ApplicationDetail> {
  return apiClient<ApplicationDetail>(`/applications/${id}/archive`, { method: 'POST' });
}

export function restoreApplication(id: string): Promise<ApplicationDetail> {
  return apiClient<ApplicationDetail>(`/applications/${id}/restore`, { method: 'POST' });
}

export function trashApplication(id: string): Promise<ApplicationDetail> {
  return apiClient<ApplicationDetail>(`/applications/${id}/trash`, { method: 'POST' });
}

export function deleteApplication(id: string): Promise<{ success: boolean }> {
  return apiClient<{ success: boolean }>(`/applications/${id}`, { method: 'DELETE' });
}

export function listStatuses(): Promise<ApplicationStatusSummary[]> {
  return apiClient<ApplicationStatusSummary[]>('/application-statuses');
}

export function listJobSources(): Promise<JobSourceSummary[]> {
  return apiClient<JobSourceSummary[]>('/job-sources');
}

export function listTags(): Promise<TagSummary[]> {
  return apiClient<TagSummary[]>('/tags');
}

export function createTag(payload: { name: string; color?: string }): Promise<TagSummary> {
  return apiClient<TagSummary>('/tags', { method: 'POST', body: payload });
}

export function listSavedViews(): Promise<SavedApplicationView[]> {
  return apiClient<SavedApplicationView[]>('/applications/saved-views');
}

export function createSavedView(payload: {
  name: string;
  filters: Record<string, string>;
}): Promise<SavedApplicationView[]> {
  return apiClient<SavedApplicationView[]>('/applications/saved-views', {
    method: 'POST',
    body: payload,
  });
}

export function deleteSavedView(viewId: string): Promise<SavedApplicationView[]> {
  return apiClient<SavedApplicationView[]>(`/applications/saved-views/${viewId}`, {
    method: 'DELETE',
  });
}
