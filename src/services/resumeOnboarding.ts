import { api } from './api';
import { preAuthOnboarding } from './preAuthOnboarding';

// Account creation is already persisted before this runs. A failed interests
// request must leave both the session and draft available for the next retry.
export async function resumeOnboarding(accessToken: string) {
  let state = await api.getOnboarding(accessToken);
  if (['completed', 'skipped'].includes(state.onboarding.status)) return state;
  if (state.onboarding.currentStep === 'welcome') state = await api.saveOnboarding('welcome', {}, accessToken);
  if (state.onboarding.currentStep === 'interests') {
    const allowed = new Set(state.categories.map(item => item.id));
    const draft = (await preAuthOnboarding.read()).filter(id => allowed.has(id));
    if (draft.length >= 3) {
      state = await api.saveOnboarding('interests', { interestIds: draft }, accessToken);
      await preAuthOnboarding.clear();
    }
  }
  return state;
}
