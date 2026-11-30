import { useEffect, useState } from 'react';
import { CONNECTOR_PROVIDERS, CONNECTOR_PERMISSIONS, CONNECTOR_TRANSPORTS } from '../src/catalog.mjs';
import './connectors.css';

type Connector = { id: string; key: string; name: string; enabled: boolean; provider: string | null; config: { endpoint: string | null; transport: string | null; permissions: string[] } };
type ConfirmAction = 'add' | 'update' | 'remove' | 'permissions';
async function post(action: string, body?: Record<string, unknown>) {
  const response = await fetch(`/api/tasks/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body ?? {}) });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.error?.message ?? 'Connector API is not mounted yet.');
  return data.data;
}
export function ConnectorsPage() {
  const [items, setItems] = useState<Connector[]>([]);
  const [blocked, setBlocked] = useState(true);
  const [killState, setKillState] = useState('unreadable');
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [transport, setTransport] = useState('rest');
  const [permissions, setPermissions] = useState<string[]>(['read']);
  const [editingId, setEditingId] = useState('');
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState<{ action: ConfirmAction; id?: string } | null>(null);
  const [message, setMessage] = useState('');
  async function refresh() { const data = await post('connectors.list'); setItems(data.items ?? []); setBlocked(data.actionsBlocked !== false); setKillState(data.killSwitch ?? 'unreadable'); }
  useEffect(() => { refresh().catch((error) => setMessage(error.message)); }, []);
  function resetForm() { setKey(''); setName(''); setEndpoint(''); setTransport('rest'); setPermissions(['read']); setEditingId(''); }
  function togglePermission(permission: string) { setPermissions((previous) => previous.includes(permission) ? previous.filter((item) => item !== permission) : [...previous, permission]); }
  function beginEdit(item: Connector) { setEditingId(item.id); setKey(item.key); setName(item.name); setEndpoint(item.config.endpoint ?? ''); setTransport(item.config.transport ?? 'rest'); setPermissions(item.config.permissions); }
  async function commit() {
    if (!confirm) return;
    setPending(true); setMessage('');
    try {
      if (confirm.action === 'add') {
        await post('connectors.add', { key, name, provider: 'custom-mcp-api', endpoint, transport, permissions, confirmed: true });
        resetForm();
      } else if (confirm.action === 'update' && confirm.id) {
        await post('connectors.update', { id: confirm.id, name, endpoint, transport, confirmed: true });
        resetForm();
      } else if (confirm.action === 'remove' && confirm.id) {
        await post('connectors.remove', { id: confirm.id, confirmed: true });
      } else if (confirm.action === 'permissions' && confirm.id) {
        await post('connectors.permissions', { id: confirm.id, permissions, confirmed: true });
      }
      await refresh(); setMessage('Connector metadata updated. No provider request was sent.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Connector update failed.'); }
    finally { setConfirm(null); setPending(false); }
  }
  return <section className="d3-connectors" aria-labelledby="d3-connectors-title">
    <header className="d3-heading"><div><span className="d3-eyebrow">CUSTOMIZE / S11</span><h2 id="d3-connectors-title">Connectors</h2><p>Manage connector metadata and requested permissions. Account OAuth and provider actions are not live.</p></div><span className="d3-pill">{killState === 'off' ? 'Kill OFF' : 'Actions paused'}</span></header>
    {message && <p className="d3-notice" role="status">{message}</p>}
    <section className="d3-panel"><div className="d3-panel-head"><h3>Provider catalogue</h3><span>Design + framework</span></div><div className="d3-provider-grid">{CONNECTOR_PROVIDERS.map((provider) => <article className="d3-provider" key={provider.id}><div className="d3-item-top"><strong>{provider.name}</strong><span className="d3-status">{provider.state}</span></div><small>{provider.category}</small><p>{provider.note}</p><span className="d3-muted">No account connected</span></article>)}</div></section>
    <section className="d3-panel"><div className="d3-panel-head"><h3>{editingId ? 'Edit MCP / REST endpoint metadata' : 'Configure MCP / REST endpoint'}</h3><span>No credential field</span></div><p className="d3-muted">Only endpoint metadata is saved. Do not include tokens, query-string keys or credentials in the URL.</p>
      <form className="d3-form" onSubmit={(event) => { event.preventDefault(); setConfirm({ action: editingId ? 'update' : 'add', ...(editingId ? { id: editingId } : {}) }); }}><label>Connector key<input value={key} onChange={(event) => setKey(event.target.value)} placeholder="my-workspace" pattern="[a-z0-9]+([a-z0-9-]{0,62})" maxLength={63} required disabled={!!editingId} /></label><label>Display name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="My workspace" maxLength={80} required /></label><label className="d3-wide">Endpoint URL<input type="url" value={endpoint} onChange={(event) => setEndpoint(event.target.value)} placeholder="https://api.example.com/mcp" required /></label><label>Transport<select value={transport} onChange={(event) => setTransport(event.target.value)}>{CONNECTOR_TRANSPORTS.map((item) => <option value={item} key={item}>{item}</option>)}</select></label>{!editingId && <fieldset className="d3-permissions"><legend>Requested permissions</legend>{CONNECTOR_PERMISSIONS.map((item) => <label key={item}><input type="checkbox" checked={permissions.includes(item)} onChange={() => togglePermission(item)} />{item}</label>)}</fieldset>}<div className="d3-form-actions"><button type="submit" disabled={blocked || pending || !key || !name || !endpoint}>{editingId ? 'Review changes' : 'Review connector setup'}</button>{editingId && <button type="button" className="d3-secondary" disabled={pending} onClick={resetForm}>Cancel edit</button>}</div></form>
      {blocked && <p className="d3-muted">Mutations stay locked when kill switch is ON/unreadable, the API is not mounted, or S22 power remains at L0. L2 + confirmation is required.</p>}
    </section>
    <section className="d3-panel"><div className="d3-panel-head"><h3>Configured registry</h3><span>{items.length} entries</span></div>{items.length === 0 ? <p className="d3-muted">No configured connectors.</p> : items.map((item) => <article className="d3-configured" key={item.id}><div className="d3-configured-main"><strong>{item.name}</strong><small>{item.config.transport ?? 'Transport not set'} · {item.config.endpoint ?? 'No endpoint'}</small><small>Permissions: {item.config.permissions.join(', ') || 'none'}</small><span className="d3-status">Metadata only / not connected</span></div><div className="d3-configured-actions"><button type="button" disabled={blocked || pending} onClick={() => beginEdit(item)}>Edit config</button><button type="button" disabled={blocked || pending} onClick={() => { setPermissions(item.config.permissions); setConfirm({ action: 'permissions', id: item.id }); }}>Edit permissions</button><button type="button" disabled={blocked || pending} onClick={() => setConfirm({ action: 'remove', id: item.id })}>Remove</button></div></article>)}</section>
    {confirm && <div className="d3-confirm" role="dialog" aria-modal="true" aria-label="Confirm connector change"><strong>{confirm.action === 'remove' ? 'Remove connector metadata?' : confirm.action === 'permissions' ? 'Save permission changes?' : confirm.action === 'update' ? 'Save endpoint changes?' : 'Save endpoint metadata?'}</strong><p>{confirm.action === 'add' ? 'Only the URL, transport and permission labels will be stored. No OAuth, token, test request or external call will happen.' : confirm.action === 'update' ? 'Only the display name, endpoint and transport metadata will change. No external request will happen.' : confirm.action === 'remove' ? 'This removes the registry entry only. It does not revoke an external provider session.' : 'Only permission metadata will change; no external request will happen.'}</p><div><button type="button" disabled={pending} onClick={() => void commit()}>{pending ? 'Saving…' : 'Haan, confirm'}</button><button type="button" disabled={pending} onClick={() => setConfirm(null)}>Cancel</button></div></div>}
  </section>;
}
