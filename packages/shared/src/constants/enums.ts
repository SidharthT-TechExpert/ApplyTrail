export enum UserRole {
  ADMIN = 'ADMIN',
  USER = 'USER',
}

export enum AccountStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  SUSPENDED = 'SUSPENDED',
}

export enum StatusCategory {
  SAVED = 'SAVED',
  IN_PROGRESS = 'IN_PROGRESS',
  INTERVIEW = 'INTERVIEW',
  OFFER = 'OFFER',
  REJECTED = 'REJECTED',
  WITHDRAWN = 'WITHDRAWN',
  CLOSED = 'CLOSED',
}

export enum WorkMode {
  REMOTE = 'REMOTE',
  HYBRID = 'HYBRID',
  ONSITE = 'ONSITE',
}

export enum EmploymentType {
  FULL_TIME = 'FULL_TIME',
  PART_TIME = 'PART_TIME',
  CONTRACT = 'CONTRACT',
  INTERNSHIP = 'INTERNSHIP',
}

export enum Priority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

export enum InterviewType {
  HR_SCREENING = 'HR_SCREENING',
  RECRUITER_CALL = 'RECRUITER_CALL',
  TECHNICAL = 'TECHNICAL',
  CODING_ASSESSMENT = 'CODING_ASSESSMENT',
  MANAGERIAL = 'MANAGERIAL',
  FINAL = 'FINAL',
  OTHER = 'OTHER',
}

export enum InterviewOutcome {
  UPCOMING = 'UPCOMING',
  PENDING = 'PENDING',
  PASSED = 'PASSED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  RESCHEDULED = 'RESCHEDULED',
}

export enum ReminderType {
  FOLLOW_UP = 'FOLLOW_UP',
  NO_RESPONSE = 'NO_RESPONSE',
  INTERVIEW_24H = 'INTERVIEW_24H',
  INTERVIEW_1H = 'INTERVIEW_1H',
  POST_INTERVIEW = 'POST_INTERVIEW',
  CUSTOM = 'CUSTOM',
}

export enum ReminderStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  SNOOZED = 'SNOOZED',
  CANCELLED = 'CANCELLED',
}

export enum NotificationChannel {
  IN_APP = 'IN_APP',
  EMAIL = 'EMAIL',
  BROWSER_PUSH = 'BROWSER_PUSH',
}

export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  READ = 'READ',
}

export enum ImportExportType {
  CSV_IMPORT = 'CSV_IMPORT',
  CSV_EXPORT = 'CSV_EXPORT',
  FULL_BACKUP = 'FULL_BACKUP',
  FULL_RESTORE = 'FULL_RESTORE',
}

export enum ImportExportStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}
