import type {
  EmploymentType,
  ImportExportStatus,
  ImportExportType,
  Priority,
  WorkMode,
} from '../constants/enums.js';

export type CsvImportField =
  | 'companyName'
  | 'jobTitle'
  | 'jobUrl'
  | 'companyWebsite'
  | 'companyLocation'
  | 'location'
  | 'workMode'
  | 'employmentType'
  | 'salaryMin'
  | 'salaryMax'
  | 'salaryCurrency'
  | 'experienceLevel'
  | 'jobDescription'
  | 'jobSourceName'
  | 'statusName'
  | 'appliedAt'
  | 'priority'
  | 'notes';

export type CsvColumnMapping = Partial<Record<CsvImportField, string>>;

export interface CsvImportRowIssue {
  rowNumber: number;
  reason: string;
  raw: Record<string, string>;
}

export interface CsvImportDuplicateMatch {
  rowNumber: number;
  companyName: string;
  jobTitle: string;
  existingApplicationId: string | null;
  reason: string;
}

export interface CsvImportPreviewRow {
  rowNumber: number;
  companyName: string;
  jobTitle: string;
  location: string | null;
  workMode: WorkMode | null;
  employmentType: EmploymentType | null;
  priority: Priority;
  statusName: string | null;
  appliedAt: string | null;
  isDuplicate: boolean;
}

export interface CsvImportResponse {
  mode: 'preview' | 'commit';
  jobId: string | null;
  headers: string[];
  suggestedMapping: CsvColumnMapping;
  totalRows: number;
  validCount: number;
  invalidRows: CsvImportRowIssue[];
  duplicates: CsvImportDuplicateMatch[];
  previewRows: CsvImportPreviewRow[];
  importedCount: number;
  skippedDuplicateCount: number;
}

export interface CsvExportRequest {
  scope?: 'all' | 'filtered' | 'selected';
  applicationIds?: string[];
  q?: string;
  statusId?: string;
  jobSourceId?: string;
  archiveState?: 'active' | 'archived' | 'trashed' | 'all';
}

export interface CsvExportResponse {
  jobId: string;
  filename: string;
  rowCount: number;
  csvContent: string;
}

export interface JobTrackBackupDocument {
  format: 'jobtrack-backup';
  version: '1.0';
  exportedAt: string;
  timezone: string;
  userPreferences: {
    defaultReminderDays: number;
    notificationPreferences: Record<string, unknown>;
    dashboardPreferences: Record<string, unknown>;
    timezone: string;
  } | null;
  companies: Array<{
    id: string;
    name: string;
    website: string | null;
    logoUrl: string | null;
    location: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  jobSources: Array<{
    id: string;
    name: string;
    isDefault: boolean;
    createdAt: string;
  }>;
  customStatuses: Array<{
    id: string;
    name: string;
    slug: string;
    category: string;
    color: string;
    sortOrder: number;
    isTerminal: boolean;
    isActive: boolean;
  }>;
  tags: Array<{
    id: string;
    name: string;
    color: string;
    createdAt: string;
  }>;
  applications: Array<{
    id: string;
    companyId: string;
    jobTitle: string;
    jobUrl: string | null;
    canonicalJobUrl: string | null;
    location: string | null;
    workMode: string | null;
    employmentType: string | null;
    salaryMin: number | null;
    salaryMax: number | null;
    salaryCurrency: string | null;
    experienceLevel: string | null;
    jobDescription: string | null;
    jobSourceId: string | null;
    currentStatusSlug: string;
    appliedAt: string | null;
    priority: string;
    notes: string | null;
    createdAt: string;
    updatedAt: string;
    statusChangedAt: string;
    archivedAt: string | null;
    deletedAt: string | null;
    tagIds: string[];
    statusHistory: Array<{
      id: string;
      previousStatusSlug: string | null;
      newStatusSlug: string;
      notes: string | null;
      changedAt: string;
      createdAt: string;
    }>;
    interviews: Array<{
      id: string;
      roundName: string;
      interviewType: string;
      scheduledAt: string;
      durationMinutes: number;
      timezone: string;
      meetingUrl: string | null;
      interviewerName: string | null;
      interviewerDetails: string | null;
      preparationNotes: string | null;
      questionsToPrepare: string | null;
      outcome: string;
      feedback: string | null;
      followUpNotes: string | null;
      createdAt: string;
      updatedAt: string;
    }>;
    reminders: Array<{
      id: string;
      interviewId: string | null;
      type: string;
      title: string;
      message: string | null;
      dueAt: string;
      status: string;
      completedAt: string | null;
      createdAt: string;
      updatedAt: string;
    }>;
  }>;
  notifications: Array<{
    id: string;
    type: string;
    title: string;
    message: string;
    channel: string;
    status: string;
    readAt: string | null;
    createdAt: string;
  }>;
}

export interface BackupCreateResponse {
  jobId: string;
  format: 'json' | 'zip';
  filename: string;
  mimeType: string;
  contentBase64: string;
  counts: {
    companies: number;
    applications: number;
    interviews: number;
    reminders: number;
    tags: number;
    notifications: number;
  };
}

export interface RestoreBackupResponse {
  mode: 'preview' | 'commit';
  jobId: string | null;
  version: string;
  exportedAt: string;
  summary: {
    companiesInBackup: number;
    applicationsInBackup: number;
    interviewsInBackup: number;
    remindersInBackup: number;
    tagsInBackup: number;
    createdCompanies: number;
    createdApplications: number;
    skippedDuplicateApplications: number;
    createdInterviews: number;
    createdReminders: number;
    createdTags: number;
  };
}

export interface ImportExportJobItem {
  id: string;
  type: ImportExportType;
  status: ImportExportStatus;
  resultSummary: Record<string, unknown> | null;
  errorSummary: Record<string, unknown> | null;
  createdAt: string;
  completedAt: string | null;
}
