import type { EmploymentType, Priority, StatusCategory, WorkMode } from '../constants/enums.js';

export interface CompanySummary {
  id: string;
  name: string;
  website: string | null;
  logoUrl: string | null;
  location: string | null;
}

export interface JobSourceSummary {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface ApplicationStatusSummary {
  id: string;
  name: string;
  slug: string;
  category: StatusCategory;
  color: string;
  sortOrder: number;
  isSystem: boolean;
  isTerminal: boolean;
  isActive: boolean;
}

export interface TagSummary {
  id: string;
  name: string;
  color: string;
}

export interface StatusHistoryItem {
  id: string;
  applicationId: string;
  previousStatus: ApplicationStatusSummary | null;
  newStatus: ApplicationStatusSummary;
  changedByUserId: string | null;
  notes: string | null;
  changedAt: string;
  createdAt: string;
}

export interface ApplicationListItem {
  id: string;
  company: CompanySummary;
  jobTitle: string;
  jobUrl: string | null;
  canonicalJobUrl: string | null;
  location: string | null;
  workMode: WorkMode | null;
  employmentType: EmploymentType | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  experienceLevel: string | null;
  jobSource: JobSourceSummary | null;
  currentStatus: ApplicationStatusSummary;
  appliedAt: string | null;
  priority: Priority;
  tags: TagSummary[];
  nextFollowUpAt: string | null;
  createdAt: string;
  updatedAt: string;
  statusChangedAt: string;
  archivedAt: string | null;
  deletedAt: string | null;
}

export interface ApplicationDetail extends ApplicationListItem {
  jobDescription: string | null;
  notes: string | null;
  statusHistory: StatusHistoryItem[];
}

export interface ApplicationDuplicateMatch {
  id: string;
  companyName: string;
  jobTitle: string;
  jobUrl: string | null;
  appliedAt: string | null;
  statusName: string;
  matchReason: 'canonical_url' | 'company_and_title';
}

export interface ExtractedJobDraft {
  companyName: string | null;
  companyWebsite: string | null;
  jobTitle: string | null;
  jobUrl: string;
  jobDescription: string | null;
  location: string | null;
  employmentType: EmploymentType | null;
  workMode: WorkMode | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
}

export interface ExtractJobUrlResponse {
  extractionStatus: 'success' | 'partial' | 'failed';
  message: string;
  draft: ExtractedJobDraft;
  duplicates: ApplicationDuplicateMatch[];
}

export interface CreateApplicationRequest {
  companyName: string;
  companyWebsite?: string;
  companyLocation?: string;
  jobTitle: string;
  jobUrl?: string;
  location?: string;
  workMode?: WorkMode;
  employmentType?: EmploymentType;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  experienceLevel?: string;
  jobDescription?: string;
  jobSourceId?: string;
  jobSourceName?: string;
  currentStatusId?: string;
  appliedAt?: string;
  priority?: Priority;
  notes?: string;
  followUpAt?: string;
  tagIds?: string[];
}

export type UpdateApplicationRequest = Partial<Omit<CreateApplicationRequest, 'currentStatusId'>>;

export interface UpdateApplicationStatusRequest {
  statusId: string;
  notes?: string;
  appliedAt?: string;
}

export interface SavedApplicationView {
  id: string;
  name: string;
  filters: Record<string, string>;
}
