export function hasFinishedOnboarding(user: { onboarding?: { status?: string } | null }) {
  return user.onboarding?.status === 'completed' || user.onboarding?.status === 'skipped';
}
