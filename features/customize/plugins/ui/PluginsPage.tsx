import { useEffect, useState } from 'react';
import { PLUGIN_CATALOG } from '../src/catalog.mjs';
import './plugins.css';

type InstalledPlugin = { id: string; key: string; name: string; enabled: boolean };
async function post(action: string, body?: Record<string, unknown>) {
  const response = await fetch(`/api/tasks/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body ?? {}) });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.error?.message ?? 'Plugins API is not mounted yet.');
  return data.data;
}
export function PluginsPage() {
  const [installed, setInstalled] = useState<InstalledPlugin[]>([]);
  const [blocked, setBlocked] = useState(true);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [confirmRemove, setConfirmRemove] = useState('');
  async function refresh() { const data = await post('plugins.list'); setInstalled(data.items ?? []); setBlocked(data.actionsBlocked !== false); }
  useEffect(() => { refresh().catch((error) => setMessage(error.message)); }, []);
  async function add(item: typeof PLUGIN_CATALOG[number]) {
    setBusy(item.id); setMessage('');
    try { await post('plugins.add', { key: item.id, name: item.name, reference_url: item.url, confirmed: true }); await refresh(); setMessage(`${item.name} reference saved. Runtime is not installed.`); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save plugin metadata.'); }
    finally { setBusy(''); }
  }
  async function toggle(item: InstalledPlugin) {
    setBusy(item.id); setMessage('');
    try { await post('plugins.enable', { id: item.id, enabled: !item.enabled, confirmed: true }); await refresh(); setMessage(item.enabled ? 'Plugin metadata disabled; no code was unloaded.' : 'Plugin metadata enabled; no code was executed.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not change plugin metadata.'); }
    finally { setBusy(''); }
  }
  async function remove() {
    if (!confirmRemove) return;
    setBusy(confirmRemove); setMessage('');
    try { await post('plugins.remove', { id: confirmRemove, confirmed: true }); await refresh(); setMessage('Plugin reference removed from the owner registry.'); setConfirmRemove(''); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not remove plugin metadata.'); }
    finally { setBusy(''); }
  }
  return <section className="d3-plugins" aria-labelledby="d3-plugins-title"><header className="d3-heading"><div><span className="d3-eyebrow">CUSTOMIZE / S11</span><h2 id="d3-plugins-title">Plugins & MCP</h2><p>Reference cards and metadata only. No third-party code is loaded.</p></div><span className="d3-pill">L0 seed</span></header>
    {message && <p className="d3-notice" role="status">{message}</p>}
    <div className="d3-plugin-grid">{PLUGIN_CATALOG.map((item) => { const saved = installed.some((entry) => entry.key === item.id); return <article className="d3-plugin-card" key={item.id}><div className="d3-item-top"><strong>{item.name}</strong><span className="d3-status">{item.status}</span></div><p>{item.category}</p><div className="d3-plugin-foot"><span>Licence: {item.licence}</span><button type="button" disabled={blocked || saved || !!busy} onClick={() => void add(item)}>{saved ? 'Saved' : busy === item.id ? 'Saving…' : 'Save reference'}</button></div><a href={item.url} target="_blank" rel="noreferrer">Reference ↗</a></article>; })}</div>
    <section className="d3-panel"><div className="d3-panel-head"><h3>Owner registry</h3><span>{installed.length} entries</span></div>{installed.length ? installed.map((item) => <div className="d3-list-row" key={item.id}><div><strong>{item.name}</strong><small>{item.key} · {item.enabled ? 'Enabled in metadata (no code execution)' : 'Disabled in metadata'}</small></div><div className="d3-list-actions"><button type="button" disabled={blocked || !!busy} onClick={() => void toggle(item)}>{item.enabled ? 'Disable' : 'Enable metadata'}</button><button type="button" disabled={blocked || !!busy} onClick={() => setConfirmRemove(item.id)}>Remove</button></div></div>) : <p className="d3-muted">No saved plugin references.</p>}<p className="d3-muted">Plugin execution, network calls and code installation are not implemented in D3 Bundle 1. Kill switch ON/unreadable blocks plugin mutations.</p></section>
    {confirmRemove && <div className="d3-confirm" role="dialog" aria-modal="true" aria-label="Confirm plugin removal"><strong>Remove this plugin reference?</strong><p>Only its owner registry metadata will be removed. No third-party package or runtime is installed.</p><div><button type="button" disabled={!!busy} onClick={() => void remove()}>{busy ? 'Removing…' : 'Haan, remove'}</button><button type="button" disabled={!!busy} onClick={() => setConfirmRemove('')}>Cancel</button></div></div>}
  </section>;
}
