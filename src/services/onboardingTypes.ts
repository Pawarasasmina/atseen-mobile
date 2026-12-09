import type { User } from '../types';
export type OnboardingAction = 'welcome' | 'interests' | 'account-type' | 'show-your-face' | 'people' | 'ticket' | 'complete';
export type SuggestedPerson = User & { userId?: string; bio?: string; category?: string; categories?: string[]; location?: { city?: string; country?: string } };
export type OnboardingState = {
  user: User & { profileType?: string; profileCategory?: string; memberNumber?: number; businessContactButtons?: string[] };
  onboarding: { status: string; currentStep: string };
  categories: { id: string; name: string; image?: string; badge?: string }[];
  profile: { interests?: string[]; city?: string; country?: string } | null;
};
