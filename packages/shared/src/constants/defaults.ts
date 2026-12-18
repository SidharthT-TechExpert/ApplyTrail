import { StatusCategory } from './enums.js';

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export const DEFAULT_REMINDER_SETTINGS = {
  inApp: true,
  email: true,
  browserPush: false,
  followUpAfterApplyDays: 5,
  noResponseDays: 14,
  interviewReminderHoursBefore: [24, 1] as const,
} as const;

export interface DefaultApplicationStatusSeed {
  name: string;
  slug: string;
  category: StatusCategory;
  color: string;
  sortOrder: number;
  isSystem: boolean;
  isTerminal: boolean;
  isActive: boolean;
}

export const DEFAULT_APPLICATION_STATUSES: readonly DefaultApplicationStatusSeed[] = [
  {
    name: 'Interested / Saved',
    slug: 'interested-saved',
    category: StatusCategory.SAVED,
    color: '#64748b',
    sortOrder: 1,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
  {
    name: 'Applied',
    slug: 'applied',
    category: StatusCategory.IN_PROGRESS,
    color: '#2563eb',
    sortOrder: 2,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
  {
    name: 'Application Viewed',
    slug: 'application-viewed',
    category: StatusCategory.IN_PROGRESS,
    color: '#0284c7',
    sortOrder: 3,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
  {
    name: 'Screening',
    slug: 'screening',
    category: StatusCategory.IN_PROGRESS,
    color: '#7c3aed',
    sortOrder: 4,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
  {
    name: 'Assessment',
    slug: 'assessment',
    category: StatusCategory.IN_PROGRESS,
    color: '#9333ea',
    sortOrder: 5,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
  {
    name: 'Interview',
    slug: 'interview',
    category: StatusCategory.INTERVIEW,
    color: '#d97706',
    sortOrder: 6,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
  {
    name: 'Offer Received',
    slug: 'offer-received',
    category: StatusCategory.OFFER,
    color: '#059669',
    sortOrder: 7,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  },
  {
    name: 'Offer Accepted',
    slug: 'offer-accepted',
    category: StatusCategory.OFFER,
    color: '#16a34a',
    sortOrder: 8,
    isSystem: true,
    isTerminal: true,
    isActive: true,
  },
  {
    name: 'Offer Declined',
    slug: 'offer-declined',
    category: StatusCategory.CLOSED,
    color: '#475569',
    sortOrder: 9,
    isSystem: true,
    isTerminal: true,
    isActive: true,
  },
  {
    name: 'Rejected',
    slug: 'rejected',
    category: StatusCategory.REJECTED,
    color: '#dc2626',
    sortOrder: 10,
    isSystem: true,
    isTerminal: true,
    isActive: true,
  },
  {
    name: 'Withdrawn',
    slug: 'withdrawn',
    category: StatusCategory.WITHDRAWN,
    color: '#71717a',
    sortOrder: 11,
    isSystem: true,
    isTerminal: true,
    isActive: true,
  },
  {
    name: 'No Response / Ghosted',
    slug: 'no-response-ghosted',
    category: StatusCategory.CLOSED,
    color: '#6b7280',
    sortOrder: 12,
    isSystem: true,
    isTerminal: true,
    isActive: true,
  },
  {
    name: 'Closed',
    slug: 'closed',
    category: StatusCategory.CLOSED,
    color: '#334155',
    sortOrder: 13,
    isSystem: true,
    isTerminal: true,
    isActive: true,
  },
] as const;

export const DEFAULT_JOB_SOURCES: readonly string[] = [
  'LinkedIn',
  'Indeed',
  'Company Career Page',
  'Referral',
  'Wellfound',
  'Naukri',
  'Instahyre',
  'Other',
] as const;
