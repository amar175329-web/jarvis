import { useCallback, useEffect, useState } from 'react';
import { safetyCenterApi, type KillView, type SafeAuditItem, type SafetyPower } from '../src/api-client';
import './safety-center.css';

const unreadable: KillView = { state: 'unreadable', epoch: null, changed_at: null };
const levelOptions = [0, 1, 2, 3, 4];

export function SafetyCenterPage() {
  const [kill, setKill] = useState<KillView>(unreadable);
  const [powers, setPowers] = useState<SafetyPower[]>([]);
  const [powerCursor, setPowerCursor] = useState<string | null>(null);
  const [audit, setAudit] = useState<SafeAuditItem[]>([]);
  const [auditCursor, setAuditCursor] = useState<{ ts: string; id: string } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, number>>({});
  const [confirmPower, setConfirmPower] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const status = await safetyCenterApi.status();
      setKill(status.kill);
      const [powerPage, auditPage] = await Promise.all([safetyCenterApi.powers(), safetyCenterApi.audit()]);
      const observed = [status.kill, powerPage.kill, auditPage.kill];
      const effectiveKill = observed.some((item) => item.state === 'unreadable')
        ? unreadable
        : observed.some((item) => item.state === 'on')
          ? observed.find((item) => item.state === 'on') as KillView
          : status.kill;
      setKill(effectiveKill);
      setPowers(powerPage.items);
      setPowerCursor(typeof powerPage.next_cursor === 'string' ? powerPage.next_cursor : null);
      setAudit(auditPage.items);
      setAuditCursor(auditPage.next_cursor && typeof auditPage.next_cursor === 'object' ? auditPage.next_cursor : null);
      setDrafts({});
      setConfirmPower(null);
    } catch (e) {
      setKill(unreadable);
      setPowers([]); setAudit([]); setPowerCursor(null); setAuditCursor(null);
      setError(e instanceof Error ? e.message : 'Safety data load nahi hui.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 5000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const controlsEnabled = kill.state === 'off' && !loading && !busy;

  const loadMorePowers = async () => {
    if (!powerCursor || !controlsEnabled) return;
    setBusy(true); setError('');
    try {
      const page = await safetyCenterApi.powers(powerCursor);
      setPowers((old) => [...old, ...page.items]);
      setPowerCursor(typeof page.next_cursor === 'string' ? page.next_cursor : null);
      setKill(page.kill);
    } catch (e) { setKill(unreadable); setError(e instanceof Error ? e.message : 'Power list load nahi hui.'); }
    finally { setBusy(false); }
  };

  const loadMoreAudit = async () => {
    if (!auditCursor || !controlsEnabled) return;
    setBusy(true); setError('');
    try {
      const page = await safetyCenterApi.audit(auditCursor);
      setAudit((old) => [...old, ...page.items]);
      setAuditCursor(page.next_cursor && typeof page.next_cursor === 'object' ? page.next_cursor : null);
      setKill(page.kill);
    } catch (e) { setKill(unreadable); setError(e instanceof Error ? e.message : 'Audit list load nahi hui.'); }
    finally { setBusy(false); }
  };

  const saveLevel = async (power: SafetyPower) => {
    const level = drafts[power.id] ?? power.autonomy_current;
    if (level === power.autonomy_current) { setConfirmPower(null); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      await safetyCenterApi.setPowerLevel(power.id, level);
      setNotice(`${power.name}: level L${level} set ho gaya.`);
      await refresh();
    } catch (e) {
      setKill(unreadable);
      setError(e instanceof Error ? e.message : 'Level change nahi hua.');
    } finally { setBusy(false); }
  };

  return <section className="page active d4-safety-page" aria-labelledby="d4-safety-title">
    <div className="d4-page-heading">
      <div><h2 id="d4-safety-title">Safety Center</h2><p>Amit ke owner session se power levels, kill status aur safe audit history.</p></div>
      <button type="button" className="d4-refresh" onClick={() => void refresh()} disabled={loading || busy || kill.state !== 'off'}>Refresh</button>
    </div>

    <section className={`card d4-kill-card is-${kill.state}`} aria-live="polite">
      <div><span className="d4-eyebrow">GLOBAL KILL SWITCH</span><h3>{kill.state === 'off' ? 'OFF — actions available by policy' : kill.state === 'on' ? 'ON — all action controls locked' : 'UNREADABLE — fail-closed'}</h3><p>{kill.epoch === null ? 'State verify nahi hui.' : `Epoch ${kill.epoch}`}{kill.changed_at ? ` · ${new Date(kill.changed_at).toLocaleString()}` : ''}</p></div>
      <span className={`d4-state-pill is-${kill.state}`}>{kill.state.toUpperCase()}</span>
    </section>

    {(error || notice) && <div className={error ? 'd4-alert' : 'd4-notice'} role={error ? 'alert' : 'status'}>{error || notice}</div>}
    {kill.state !== 'off' && <div className="d4-lock-note"><b>Controls locked.</b> Kill switch ON ya unreadable hai. Is page se kill switch OFF nahi kiya ja sakta.</div>}
    {loading && <p className="d4-muted">Safety settings load ho rahi hain…</p>}

    <section className="card d4-section-card" aria-labelledby="d4-powers-title">
      <div className="d4-section-head"><div><h3 id="d4-powers-title">Power registry</h3><p>Class, current level aur allowed maximum.</p></div><span className="d4-count">{powers.length} loaded</span></div>
      <div className="d4-class-legend"><span><b>A</b> Read own data · cap L4</span><span><b>B</b> Reversible · cap L3</span><span><b>C</b> Sensitive / irreversible · cap L2</span></div>
      {!loading && powers.length === 0 && <p className="d4-muted">Power list abhi available nahi hai.</p>}
      <div className="d4-power-list">
        {powers.map((power) => {
          const selected = drafts[power.id] ?? power.autonomy_current;
          return <article className="d4-power-row" key={power.id}>
            <div className="d4-power-main">
              <div className="d4-power-title"><b>{power.name}</b><span className={`d4-class-pill class-${power.power_class.toLowerCase()}`}>Class {power.power_class}</span></div>
              <code>{power.id}</code>
              <small>{power.owner_squad} · {power.reversible ? 'reversible' : 'irreversible'}{power.personal_or_irreversible ? ' · personal/irreversible cap' : ''}</small>
            </div>
            <div className="d4-power-controls">
              <div className="d4-levels"><span>Current <b>L{power.autonomy_current}</b></span><span>Allowed max <b>L{power.max_level}</b></span><span>Registry max <b>L{power.registry_max_level}</b></span></div>
              <label className="d4-level-select">Set level
                <select aria-label={`Set level for ${power.name}`} value={selected} disabled={!controlsEnabled || power.max_level < 0} onChange={(e: { target: HTMLSelectElement }) => { setDrafts((old) => ({ ...old, [power.id]: Number(e.target.value) })); setConfirmPower(power.id); }}>
                  {levelOptions.filter((level) => level <= power.max_level).map((level) => <option key={level} value={level}>L{level}</option>)}
                </select>
              </label>
              {confirmPower === power.id && selected !== power.autonomy_current && <div className="d4-level-confirm"><span>L{power.autonomy_current} → L{selected}. Confirm change?</span><div><button type="button" disabled={!controlsEnabled || selected > power.max_level} onClick={() => void saveLevel(power)}>Confirm</button><button type="button" className="secondary" disabled={!controlsEnabled} onClick={() => { setConfirmPower(null); setDrafts((old) => { const next = { ...old }; delete next[power.id]; return next; }); }}>Cancel</button></div></div>}
            </div>
          </article>;
        })}
      </div>
      {powerCursor && <button type="button" className="d4-load-more" disabled={!controlsEnabled} onClick={() => void loadMorePowers()}>Load more powers</button>}
    </section>

    <section className="card d4-section-card" aria-labelledby="d4-audit-title">
      <div className="d4-section-head"><div><h3 id="d4-audit-title">Safety audit</h3><p>Metadata-only history. Private text aur secrets yahan nahi aate.</p></div><span className="d4-count">{audit.length} loaded</span></div>
      {audit.length === 0 && <p className="d4-muted">Safety-related changes ka audit abhi nahi hai.</p>}
      <div className="d4-audit-list">
        {audit.map((item) => <article className="d4-audit-row" key={item.id}>
          <span className={item.ok ? 'd4-audit-dot ok' : 'd4-audit-dot'} />
          <div><b>{item.action}</b><small>{item.actor} · {new Date(item.ts).toLocaleString()} · {item.ok ? 'success' : 'blocked'}</small>
            <p>{Object.entries(item.detail).map(([key, value]) => `${key.replaceAll('_', ' ')}: ${value}`).join(' · ') || 'Safe metadata only'}</p>
          </div>
        </article>)}
      </div>
      {auditCursor && <button type="button" className="d4-load-more" disabled={!controlsEnabled} onClick={() => void loadMoreAudit()}>Load more audit entries</button>}
    </section>
    <p className="d4-footnote">L0 observe · L1 suggest · L2 confirm · L3 act then tell · L4 safe reversible actions only.</p>
  </section>;
}
