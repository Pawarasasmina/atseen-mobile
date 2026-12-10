import type { User } from '../types';

// Account type controls which setup tools are visible. Verification and
// monetization permissions are checked by their existing APIs when used.
export function professionalAccount(profile?: User | null, fallback?: User | null): boolean {
  const type = profile?.profileAccountType || profile?.profileType || fallback?.profileAccountType || fallback?.profileType;
  if (type) return type === 'creator' || type === 'business';
  return Boolean(profile?.isCreator || profile?.creatorApprovalStatus === 'approved' || profile?.role === 'creator');
}
