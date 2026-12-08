import type { IdentityApplication, IdentityForm, VerificationDocumentField } from '../services/verificationTypes';
export function identityUploadError(field: VerificationDocumentField, type: string, size?: number): string | null {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', ...(field === 'selfieWithDocument' ? [] : ['application/pdf'])];
  if (!allowed.includes(type)) return 'Choose a JPEG, PNG or WebP image, or a PDF for an identity document.';
  if (size === 0 || (size !== undefined && size > 10 * 1024 * 1024)) return 'Choose a complete file of 10 MB or smaller.';
  return null;
}
export function identityForm(application?: IdentityApplication | null): IdentityForm {
  return { legalFullName: application?.legalFullName || '', dateOfBirth: application?.dateOfBirth?.slice(0, 10) || '', country: application?.country || '', issuingCountry: application?.issuingCountry || '', documentType: application?.documentType || 'passport', expiryDate: application?.expiryDate?.slice(0, 10) || '', ageConfirmed: application?.ageConfirmed === true, informationConfirmed: application?.informationConfirmed === true, policyAccepted: application?.policyAccepted === true, policyVersion: application?.policyVersion || 'identity-manual-v1' };
}
export function identitySubmissionError(form: IdentityForm, application: IdentityApplication, now = new Date()): string | null {
  if (!form.legalFullName.trim()) return 'Enter your legal full name.';
  const dob = new Date(form.dateOfBirth);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.dateOfBirth) || !Number.isFinite(dob.getTime()) || dob.toISOString().slice(0, 10) !== form.dateOfBirth) return 'Enter your date of birth as YYYY-MM-DD.';
  if (dob > new Date(Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate()))) return 'Identity verification is available from age 18.';
  if (!form.country.trim() || !form.issuingCountry.trim()) return 'Enter your country and the document issuing country.';
  if (!application.documentFront) return 'Upload the front of your identity document.';
  if (form.documentType !== 'passport' && !application.documentBack) return 'Upload the back of your identity document.';
  if (!application.selfieWithDocument) return 'Upload a selfie holding your identity document.';
  if (form.expiryDate) { const date = new Date(form.expiryDate); if (!/^\d{4}-\d{2}-\d{2}$/.test(form.expiryDate) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== form.expiryDate || date < now) return 'Enter a valid, unexpired document expiry date.'; }
  if (!form.ageConfirmed || !form.informationConfirmed || !form.policyAccepted) return 'Confirm your age, information, and consent to identity review.';
  return null;
}
