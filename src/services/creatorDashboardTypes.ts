export type DashboardMetric = { value: number | null; changePercent?: number | null; periodLabel?: string; medianResponseMinutes?: number | null };
export type DashboardBar = { label: string; percent: number; value?: number; color?: string };
export type DashboardPerformer = { id?: string; title: string; metricLabel: string };
export type CreatorDashboard = {
  creatorPath: { publishedSeen: boolean; wallPost: boolean; followsThree: boolean; profilePhotos: boolean; completed: number; total: number };
  overview: {
    reach: DashboardMetric; seenViews: DashboardMetric; profileVisits: DashboardMetric; newFollowers: DashboardMetric; responseRate: DashboardMetric;
    earnings: { amount: number; changePercent: number | null };
    bestPerformers: { seen?: DashboardPerformer | null; wallPost?: DashboardPerformer | null; status?: DashboardPerformer | null; location?: DashboardPerformer | null };
    discoverySources: DashboardBar[]; recentActivity: { text: string; createdAt: string }[];
  };
  audience: { followers: number; newFollowersThisMonth: number; newVsReturning: { newPercent: number | null; returningPercent: number | null }; topCities: DashboardBar[]; interests: { label: string }[]; enteredWorldThisWeek: number; mutualConnections: number; averageStoryViews: number | null };
  earnings: { thisMonth: number; changePercent: number | null; bySource: Record<string, number>; residents: { count: number; monthlyRecurringRevenue: number }; recent: { id: string; description: string; amount: number; createdAt: string; counterparty?: { name?: string; username?: string; avatar?: string }; metadata?: { stars?: number } }[] };
};
export type GrowPerson = { name?: string; username?: string; avatar?: string; isCreator?: boolean };
export type GrowInvitationLanding = {
  code: string; inviter: GrowPerson; joinedCount: number; fanNumber: number;
  previews: { id: string; title: string; coverUrl: string; resourceType?: string }[];
};
export type GrowReferral = { id: string; type?: string; attributedAt?: string; person?: GrowPerson | null; earningsAmount?: number; coins?: number; joinedLabel?: string };
export type GrowCreator = GrowReferral & { creatorMonthEarningsAmount?: number; monthEarningsAmount?: number; monthsLeft?: number };
export type GrowSource = 'instagram' | 'tiktok' | 'seen' | 'other';
export type CreatorGrow = {
  codes?: { creator?: string; friend?: string };
  counts?: { total?: number; creators?: number; friends?: number; spotlightRemaining?: number };
  config?: { spotlightGoal?: number; months?: number; sourceAttributionVersion?: number; creatorReferral?: { enabled?: boolean; months?: number; firstPayoutDays?: number; minimumCreatorMonthlyUsd?: number } };
  sources?: { source: GrowSource; label: string; count: number; percent: number }[];
  earnings?: { amount?: number } | null;
  creatorReferral?: { enabled: boolean; thisMonthAmount: number; creators: GrowCreator[] };
  recent?: GrowReferral[];
};
