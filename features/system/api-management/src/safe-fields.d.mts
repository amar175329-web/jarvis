export function safeVaultRecord(row: unknown): { id: string; provider: string; label: string; fingerprint: string | null; status: string; created_at: string | null; expires_at: string | null } | null;
export const VAULT_PUBLIC_COLUMNS: string;
export const VAULT_FORBIDDEN_FIELDS: readonly string[];
