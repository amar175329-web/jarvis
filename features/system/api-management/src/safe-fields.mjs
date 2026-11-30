export function safeVaultRecord(row) {
  if (!row || typeof row !== 'object') return null;
  return {
    id: typeof row.id === 'string' ? row.id : '',
    provider: typeof row.provider === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(row.provider) ? row.provider : 'unknown',
    label: typeof row.label === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ._:+()/-]{0,79}$/.test(row.label) ? row.label : 'Credential',
    fingerprint: typeof row.fingerprint === 'string' && /^[A-Za-z0-9:_-]{8,128}$/.test(row.fingerprint) ? row.fingerprint : null,
    status: row.revoked_at ? 'revoked' : (row.status === 'active' ? 'active' : 'pending'),
    created_at: typeof row.created_at === 'string' ? row.created_at : null,
    expires_at: typeof row.expires_at === 'string' ? row.expires_at : null,
  };
}

export const VAULT_PUBLIC_COLUMNS = 'id,provider,label,fingerprint,status,created_at,expires_at,revoked_at';
export const VAULT_FORBIDDEN_FIELDS = Object.freeze(['secret', 'token', 'access_token', 'refresh_token', 'api_key', 'ciphertext', 'nonce', 'auth_tag', 'encryption_key']);
