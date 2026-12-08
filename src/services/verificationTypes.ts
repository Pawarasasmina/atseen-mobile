export type VerificationDocumentField = 'documentFront' | 'documentBack' | 'selfieWithDocument';
export type IdentityForm = {
  legalFullName: string; dateOfBirth: string; country: string; issuingCountry: string;
  documentType: 'passport' | 'national_id' | 'driver_license'; expiryDate: string;
  ageConfirmed: boolean; informationConfirmed: boolean; policyAccepted: boolean; policyVersion: string;
};
export type VerificationDocument = { originalName: string; mimeType: string; size: number };
export type IdentityApplication = Partial<IdentityForm> & Partial<Record<VerificationDocumentField, VerificationDocument | null>> & {
  id: string; status: string; purpose?: string; creatorVisibleMessage?: string; rejectionReason?: string; changesRequestedReasons?: string[];
};
export type BankForm = { accountHolder: string; bankName: string; country: string; currency: string; accountNumber: string; swift: string; routing: string; confirmOwnership: boolean };
export type BankApplication = { id: string; status: string; accountHolder: string; bankName: string; country: string; currency: string; accountLast4: string; version: number; reviewMessage?: string };
export type BankSetup = { available: boolean; bank: BankApplication | null; bankReady: boolean; bankStatus: string };
