import { useCallback, useEffect, useState } from 'react';
import { approvalsApi, type Approval, type ApprovalCursor } from '../src/api-client';
import { type KillView } from '../../../features/system/safety-center/src/api-client';
import './approvals.css';

const unreadable: KillView = { state: 'unreadable', epoch: null, changed_at: null };
function prettyDate(value: string | null) { return value ? new Date(value).toLocaleString() : '—'; }

export function ApprovalsPage() {
  const [items, setItems] = useState<Approval[]>([]);
  const [cursor, setCursor] = useState<ApprovalCursor | null>(null);
  const [kill, setKill] = useState<KillView>(unreadable);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [pendingId, setPendingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const page = await approvalsApi.list();
      setItems(page.items); setCursor(page.next_cursor); setKill(page.kill); setPendingId('');
    } catch (e) {
      setItems([]); setCursor(null); setKill(unreadable);
      setError(e instanceof Error ? e.message : 'Approvals load nahi hui.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 5000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const controlsEnabled = kill.state === 'off' && !loading && !busyId;
  const loadMore = async () => {
    if (!cursor || !controlsEnabled) return;
    setLoading(true); setError('');
    try {
      const page = await approvalsApi.list(cursor);
      setItems((old) => [...old, ...page.items]); setCursor(page.next_cursor); setKill(page.kill);
    } catch (e) { setKill(unreadable); setError(e instanceof Error ? e.message : 'More approvals load nahi hui.'); }
    finally { setLoading(false); }
  };
  const revoke = async (approval: Approval) => {
    if (pendingId !== approval.id || !controlsEnabled) return;
    setBusyId(approval.id); setError(''); setNotice('');
    try {
      const result = await approvalsApi.revoke(approval);
      setItems((old) => old.map((item) => item.id === approval.id ? result.approval : item));
      setKill(result.kill); setNotice('One-time approval revoke ho gayi.'); setPendingId('');
    } catch (e) { setKill(unreadable); setError(e instanceof Error ? e.message : 'Approval revoke nahi hui.'); }
    finally { setBusyId(''); }
  };

  return <section className="page active d4-approvals-page" aria-labelledby="d4-approvals-title">
    <div className="d4-page-heading"><div><h2 id="d4-approvals-title">Approvals</h2><p>Automation approvals — har approval ek exact definition hash aur ek run se bandhi hai.</p></div><button type="button" className="d4-refresh" onClick={() => void refresh()} disabled={loading || Boolean(busyId) || kill.state !== 'off'}>Refresh</button></div>
    <section className={`card d4-approval-kill is-${kill.state}`} aria-live="polite">
      <div><span className="d4-eyebrow">GLOBAL KILL SWITCH</span><b>{kill.state === 'off' ? 'OFF — revoke controls available' : kill.state === 'on' ? 'ON — controls locked' : 'UNREADABLE — fail-closed'}</b></div>
      <span className={`d4-state-pill is-${kill.state}`}>{kill.state.toUpperCase()}</span>
    </section>
    {(error || notice) && <div className={error ? 'd4-alert' : 'd4-notice'} role={error ? 'alert' : 'status'}>{error || notice}</div>}
    {kill.state !== 'off' && <div className="d4-lock-note"><b>Revoke disabled.</b> Kill switch ON ya unreadable hone par koi approval action nahi chalega.</div>}
    <section className="card d4-approval-list-card">
      <div className="d4-section-head"><div><h3>One-time approvals</h3><p>Definition badle to purani approval match nahi karegi.</p></div><span className="d4-count">{items.length} loaded</span></div>
      {loading && <p className="d4-muted">Approvals load ho rahi hain…</p>}
      {!loading && items.length === 0 && <p className="d4-muted">Abhi koi automation approval nahi hai.</p>}
      <div className="d4-approval-list">
        {items.map((item) => <article key={item.id} className="d4-approval-row">
          <div className="d4-approval-top"><b>Automation approval</b><span className={`d4-approval-state state-${item.state}`}>{item.state}</span></div>
          <dl>
            <div><dt>Automation ID</dt><dd><code>{item.automation_id}</code></dd></div>
            <div><dt>Definition SHA-256</dt><dd><code className="d4-definition-hash" title={item.definition_hash}>{item.definition_hash}</code></dd></div>
            <div><dt>Approved</dt><dd>{prettyDate(item.approved_at)}</dd></div>
            <div><dt>Expires</dt><dd>{prettyDate(item.expires_at)}</dd></div>
            {item.consumed_at && <div><dt>Consumed</dt><dd>{prettyDate(item.consumed_at)}</dd></div>}
            {item.revoked_at && <div><dt>Revoked</dt><dd>{prettyDate(item.revoked_at)}</dd></div>}
          </dl>
          <div className="d4-approval-actions">
            {item.state === 'approved' && item.one_time && <>
              {pendingId !== item.id ? <button type="button" disabled={!controlsEnabled} onClick={() => setPendingId(item.id)}>Revoke</button> : <>
                <span>Is exact hash ki approval revoke karein?</span>
                <button type="button" disabled={!controlsEnabled || busyId === item.id} onClick={() => void revoke(item)}>{busyId === item.id ? 'Revoking…' : 'Confirm revoke'}</button>
                <button type="button" className="secondary" disabled={!controlsEnabled} onClick={() => setPendingId('')}>Keep</button>
              </>}
            </>}
            {item.state !== 'approved' && <small>No action available for this approval.</small>}
          </div>
        </article>)}
      </div>
      {cursor && <button type="button" className="d4-load-more" disabled={!controlsEnabled} onClick={() => void loadMore()}>Load more approvals</button>}
    </section>
    <p className="d4-footnote">Approval ek baar consume hoti hai. Revoke hone ke baad same approval dobara use nahi ho sakti.</p>
  </section>;
}
