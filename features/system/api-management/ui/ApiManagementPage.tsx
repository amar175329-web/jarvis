import { useEffect, useState } from 'react';
import './api-management.css';
type VaultItem = { id: string; provider: string; label: string; fingerprint: string | null; status: string; created_at: string | null; expires_at: string | null };
async function post(action: string, body?: Record<string, unknown>) {
  const response = await fetch(`/api/tasks/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body ?? {}) });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.error?.message ?? 'API Management handler is not mounted or vault proposal is not applied.');
  return data.data;
}
export function ApiManagementPage() {
  const [items, setItems] = useState<VaultItem[]>([]);
  const [message, setMessage] = useState('Vault schema is proposal-only; no API key input is available in this UI.');
  const [pendingId, setPendingId] = useState('');
  const [confirmId, setConfirmId] = useState('');
  useEffect(() => { post('api-keys.list').then((data) => setItems(data.items ?? [])).catch((error) => setMessage(error.message)); }, []);
  async function revoke(id: string) {
    setPendingId(id); setMessage('');
    try { await post('api-keys.revoke', { id, confirmed: true }); const data = await post('api-keys.list'); setItems(data.items ?? []); setMessage('Credential reference revoked. No key value was read or displayed.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Revoke failed.'); }
    finally { setPendingId(''); setConfirmId(''); }
  }
  return <section className="d3-vault" aria-labelledby="d3-vault-title"><header className="d3-heading"><div><span className="d3-eyebrow">SYSTEM / S11</span><h2 id="d3-vault-title">API Management</h2><p>Credential inventory metadata only. Secret values never enter the browser.</p></div><span className="d3-pill">Server-side vault</span></header>
    <p className="d3-notice" role="status">{message}</p>
    <section className="d3-panel"><div className="d3-panel-head"><h3>Stored credentials</h3><span>{items.length} entries</span></div>{items.length === 0 ? <p className="d3-muted">No vault metadata available.</p> : items.map((item) => <article className="d3-vault-row" key={item.id}><div><strong>{item.label}</strong><small>{item.provider} · {item.fingerprint ?? 'fingerprint unavailable'}</small><span className="d3-status">{item.status}</span></div><button type="button" disabled={item.status === 'revoked' || !!pendingId} onClick={() => setConfirmId(item.id)}>{item.status === 'revoked' ? 'Revoked' : 'Revoke'}</button></article>)}</section>
    <section className="d3-panel"><h3>Security contract</h3><ul><li>Raw API keys and OAuth tokens are not accepted by this browser UI.</li><li>Only server-side encryption/decryption is allowed; encryption keys stay in server environment/KMS.</li><li>Browser responses contain labels, provider, state, fingerprint and dates only—never ciphertext or token material.</li><li>No model calls, logs or reports may contain private values.</li></ul></section>
    {confirmId && <div className="d3-confirm" role="dialog" aria-modal="true" aria-label="Confirm credential revocation"><strong>Revoke this credential reference?</strong><p>Revocation is an external/security action and needs S22 L2 approval plus explicit confirmation.</p><div><button type="button" disabled={!!pendingId} onClick={() => void revoke(confirmId)}>{pendingId ? 'Revoking…' : 'Haan, revoke'}</button><button type="button" disabled={!!pendingId} onClick={() => setConfirmId('')}>Cancel</button></div></div>}
  </section>;
}
