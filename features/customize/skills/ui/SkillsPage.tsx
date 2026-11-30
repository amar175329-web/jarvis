import { useEffect, useState } from 'react';
import { SKILL_CATALOG } from '../src/catalog.mjs';
import './skills.css';

type Item = { id: string; key: string; name: string; summary?: string; enabled: boolean };
async function post(action: string, body?: Record<string, unknown>) {
  const response = await fetch(`/api/tasks/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body ?? {}) });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) throw new Error(payload?.error?.message ?? 'Skills API is not mounted yet.');
  return payload.data;
}
export function SkillsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [summary, setSummary] = useState('');
  const [editingId, setEditingId] = useState('');
  const [confirmRemove, setConfirmRemove] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [blocked, setBlocked] = useState(true);
  async function refresh() {
    const data = await post('skills.list');
    setItems(data.items ?? []);
    setBlocked(data.actionsBlocked !== false);
  }
  useEffect(() => { refresh().catch((error) => setMessage(error.message)); }, []);
  function resetForm() { setKey(''); setName(''); setSummary(''); setEditingId(''); }
  function edit(item: Item) { setKey(item.key); setName(item.name); setSummary(item.summary ?? ''); setEditingId(item.id); }
  async function save() {
    setPending(true); setMessage('');
    try {
      await post(editingId ? 'skills.update' : 'skills.add', { ...(editingId ? { id: editingId } : {}), key, name, summary, confirmed: true });
      await refresh(); resetForm(); setMessage('Skill metadata saved. Skill execution is not enabled.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Save failed.'); }
    finally { setPending(false); }
  }
  async function remove() {
    if (!confirmRemove) return;
    setPending(true); setMessage('');
    try { await post('skills.remove', { id: confirmRemove, confirmed: true }); await refresh(); setConfirmRemove(''); if (editingId === confirmRemove) resetForm(); setMessage('Skill metadata removed.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Remove failed.'); }
    finally { setPending(false); }
  }
  return <section className="d3-page" aria-labelledby="d3-skills-title">
    <header className="d3-heading"><div><span className="d3-eyebrow">CUSTOMIZE / S11</span><h2 id="d3-skills-title">Skills</h2><p>Skill catalogue and metadata. No prompts are executed in this bundle.</p></div><span className="d3-pill">L0 seed</span></header>
    {message && <p className="d3-notice" role="status">{message}</p>}
    <section className="d3-panel"><div className="d3-panel-head"><h3>Reference catalogue</h3><span>External status: UNVERIFIED</span></div>
      <div className="d3-cards">{SKILL_CATALOG.map((item) => <article className="d3-item" key={item.id}><div className="d3-item-top"><strong>{item.name}</strong><span className="d3-status">{item.status}</span></div><p>{item.note}</p><a href={item.url} target="_blank" rel="noreferrer">Research reference ↗</a></article>)}</div>
    </section>
    <section className="d3-panel"><div className="d3-panel-head"><h3>Your skill metadata</h3><span>{items.length} saved</span></div>
      {items.length === 0 ? <p className="d3-muted">No owner skill entries yet.</p> : <div className="d3-list">{items.map((item) => <div className="d3-list-row" key={item.id}><div><strong>{item.name}</strong><small>{item.key}{item.summary ? ` · ${item.summary}` : ''}</small></div><div className="d3-list-actions"><button type="button" disabled={blocked || pending} onClick={() => edit(item)}>Edit</button><button type="button" disabled={blocked || pending} onClick={() => setConfirmRemove(item.id)}>Remove</button></div></div>)}</div>}
      <form className="d3-form" onSubmit={(event) => { event.preventDefault(); void save(); }}><label>Skill key<input value={key} onChange={(event) => setKey(event.target.value)} placeholder="example-skill" pattern="[a-z0-9]+([a-z0-9-]{0,62})" maxLength={63} required /></label><label>Name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required /></label><label>Short summary (no private details)<input value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={160} /></label><div className="d3-form-actions"><button disabled={pending || blocked || !key || !name}>{pending ? 'Saving…' : editingId ? 'Save changes' : 'Save metadata'}</button>{editingId && <button type="button" className="d3-secondary" disabled={pending} onClick={resetForm}>Cancel edit</button>}</div></form>
      {blocked && <p className="d3-muted">Mutations are locked until LEAD mounts the API and S22 approves the L2 power. Skill execution remains out of scope.</p>}
    </section>
    {confirmRemove && <div className="d3-confirm" role="dialog" aria-modal="true" aria-label="Confirm skill removal"><strong>Remove this skill metadata?</strong><p>Only the owner's saved descriptor will be removed. No skill code or prompt is executed.</p><div><button type="button" disabled={pending} onClick={() => void remove()}>{pending ? 'Removing…' : 'Haan, remove'}</button><button type="button" disabled={pending} onClick={() => setConfirmRemove('')}>Cancel</button></div></div>}
  </section>;
}
