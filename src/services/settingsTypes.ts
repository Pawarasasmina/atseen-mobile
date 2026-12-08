export type PrivacySettings = {
  role?: string;
  memberNumber?: number;
  showMemberNumber?: boolean;
  privacySettings: Record<string, string | boolean>;
};
export type AccountType = 'personal' | 'creator' | 'business';
export type AccountSettings = {
  account: { email?: string; profileAccountType?: AccountType; profileCategory?: string; businessContactButtons?: string[]; businessContactButtonsConfigured?: boolean };
  preferences?: { preferredLanguage?: string; timezone?: string; phoneNumber?: string };
};
export type MonetizationSettings = {
  enabled: boolean; verified: boolean; payoutsReady: boolean; accountType: AccountType; country: string; dateOfBirth?: string;
  hasDateOfBirth?: boolean; category?: string; sellerReady?: boolean;
  policy: { enabled: boolean; supportedCountries: string[]; termsVersion: string };
  eligibility: { age: boolean; country: boolean; terms: boolean; standing: boolean };
  tools: Record<string, boolean>;
};
export type AiStatus = { used: number; dailyLimit: number; remaining: number; maxTriesPerSeen: number; resetAt: string };
export type SettingsMembership = {
  id: string; status: string; autoRenew: boolean; currentPeriodEnd: string; starsPerPeriod: number;
  memberNumber?: number | null; cancelAtPeriodEnd?: boolean;
  joinedAt?: string; currentPeriodStart?: string;
  title?: string; premiumPublication?: { id?: string; _id?: string; title?: string } | null; creator?: { displayName?: string; name?: string; avatar?: string; avatarUrl?: string };
};
export type ContentSettings = {
  categories: { id: string; name?: string; label?: string; emoji?: string }[];
  profile: { interests?: string[]; city?: string; discoveryPreferences?: Record<string, string> };
};
export type AccountOwnership = { unwithdrawnUsd: number; graceDays?: number };
export type PayoutWallet = {
  starsPerUsd?: number;
  availableIncomeUsd?: number; availableIncomeStars?: number; pendingIncomeUsd?: number;
  clearingDays?: number; clearingLevel?: string; withdrawalMinimumUsd?: number;
  requestedPayoutMinimumUsd?: number; automaticPayoutMinimumUsd?: number; automaticPayoutDayOfMonth?: number;
  payouts?: { bankReady?: boolean; bankName?: string; bankLast4?: string; bankStatus?: string; automaticPayout?: boolean; refundsDeductedUsd?: number; standard?: { enabled?: boolean; feeUsd?: number } };
};
export type PayoutReceipt = { id: string; starsAmount: number; usdAmount: number; status: string; bankLast4?: string; estimatedArrival?: string };
export type VerificationBadgeStatus = { status: string; bankReady?: boolean; bankStatus?: string; bankAvailable?: boolean; available?: boolean };
