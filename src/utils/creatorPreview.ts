// Mirrors the web setting's account-scoped sessionStorage flag. This is
// presentation state only, and deliberately never calls or changes the backend.
const enabledAccounts = new Set<string>();
export const creatorPreviewSession = {
  read(accountId: string): boolean { return enabledAccounts.has(accountId); },
  write(accountId: string, enabled: boolean): void {
    if (enabled) enabledAccounts.add(accountId);
    else enabledAccounts.delete(accountId);
  },
};
