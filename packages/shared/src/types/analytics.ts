import type { StatusCategory, WorkMode } from '../constants/enums.js';

export type DashboardDatePreset =
  'today' | '7d' | '30d' | '90d' | 'this_month' | 'previous_month' | 'custom' | 'all';

export interface DashboardFilterParams {
  preset?: DashboardDatePreset;
  from?: string;
  to?: string;
  statusId?: string;
  jobSourceId?: string;
  workMode?: WorkMode;
  location?: string;
}

export interface DashboardSummaryCards {
  totalApplications: number;
  jobsSaved: number;
  jobsApplied: number;
  applicationsInProgress: number;
  interviewsScheduled: number;
  upcomingInterviews: number;
  offersReceived: number;
  rejectedApplications: number;
  pendingResponses: number;
  followUpsDue: number;
  applicationsWithNoResponse: number;
  archivedApplications: number;
}

export interface DistributionItem {
  key: string;
  label: string;
  count: number;
  color?: string;
}

export interface TrendPoint {
  bucket: string;
  label: string;
  applications: number;
  interviews: number;
  offers: number;
}

export interface FunnelStage {
  stage: string;
  count: number;
  conversionFromSubmittedPct: number;
}

export interface ConversionRates {
  submittedDenominator: number;
  responsesReceived: number;
  interviewsObtained: number;
  offersReceived: number;
  rejectionsReceived: number;
  responseRatePct: number;
  interviewConversionRatePct: number;
  offerConversionRatePct: number;
  rejectionRatePct: number;
  formulaDefinitions: {
    denominator: string;
    responseRate: string;
    interviewConversionRate: string;
    offerConversionRate: string;
    rejectionRate: string;
  };
}

export interface TimeMetrics {
  avgTimeToFirstResponseDays: number | null;
  avgTimeToInterviewDays: number | null;
  avgTimeToOfferDays: number | null;
}

export interface StatusDurationItem {
  statusId: string;
  statusName: string;
  category: StatusCategory;
  color: string;
  avgDays: number;
  sampleCount: number;
}

export interface SourcePerformanceItem {
  sourceId: string | null;
  sourceName: string;
  totalApplied: number;
  interviews: number;
  offers: number;
  interviewRatePct: number;
  offerRatePct: number;
}

export interface GoalProgress {
  weeklyTarget: number;
  weeklyApplied: number;
  weeklyPct: number;
  monthlyTarget: number;
  monthlyApplied: number;
  monthlyPct: number;
}

export interface FollowUpAttentionItem {
  id: string;
  companyName: string;
  jobTitle: string;
  statusName: string;
  appliedAt: string | null;
  daysSinceStatusChange: number;
}

export interface DashboardOverviewResponse {
  timezone: string;
  summary: DashboardSummaryCards;
  conversions: ConversionRates;
  timing: TimeMetrics;
  statusDistribution: DistributionItem[];
  companyDistribution: DistributionItem[];
  locationDistribution: DistributionItem[];
  followUpAttention: FollowUpAttentionItem[];
  goals: GoalProgress;
}

export interface DashboardTrendsResponse {
  weekly: TrendPoint[];
  monthly: TrendPoint[];
}

export interface DashboardFunnelResponse {
  stages: FunnelStage[];
  denominator: number;
  excludedSavedAndWithdrawn: number;
}

export interface AnalyticsOverviewResponse {
  timezone: string;
  summary: DashboardSummaryCards;
  conversions: ConversionRates;
  timing: TimeMetrics;
  trends: DashboardTrendsResponse;
  funnel: DashboardFunnelResponse;
  interviewOutcomes: DistributionItem[];
  companyDistribution: DistributionItem[];
  locationDistribution: DistributionItem[];
}
