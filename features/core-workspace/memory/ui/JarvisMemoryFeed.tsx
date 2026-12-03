import { useMemo, useState } from 'react';
import type { MemoryPurpose } from '../../../../packages/memory/src/types';
import './jarvis-memory-feed.css';

export type JarvisMemoryFeedItem = {
  id: string;
  kind: string;
  title?: string;
  body?: string;
  source: 'amit_said' | 'observed' | 'inferred';
  confidence: number;
  why: string;
  origin: 'chat' | 'voice' | 'ui' | 'import' | 'job' | 'web' | 'screen' | 'message' | 'tool' | 'file';
  tier: 'normal' | 'sensitive';
  private: boolean;
  pinned: boolean;
  created_at: string;
  thread_id?: string | null;
  undo_event_id?: string | null;
};
export type JarvisMemoryActionResult = { eventId: string | null; undoUntil?: string };
export type JarvisMemoryFeedProps = {
  rows: readonly JarvisMemoryFeedItem[];
  status: 'connected' | 'khaali' | 'error' | 'disabled';
  busy?: boolean;
  onForget: (id: string) => Promise<JarvisMemoryActionResult>;
  onPin: (id: string, pinned: boolean) => Promise<JarvisMemoryActionResult>;
  onMakePrivate: (id: string) => Promise<JarvisMemoryActionResult>;
  onUndo: (eventId: string) => Promise<void>;
  onUnlockPurpose: (purpose: MemoryPurpose) => Promise<readonly JarvisMemoryFeedItem[]>;
  onRefresh?: () => Promise<void>;
};
const PURPOSES: MemoryPurpose[] = ['plan_workout', 'day_status', 'medicine_reminder', 'budget', 'ask'];

/** Controlled feed: its rows must come from the owner-scoped memory.list/feed API. */
export function JarvisMemoryFeed(props: JarvisMemoryFeedProps) {
  const [working, setWorking] = useState<string>('');
  const [undoById, setUndoById] = useState<Record<string, string>>({});
  const [purposeText, setPurposeText] = useState('');
  const [unlockedRows, setUnlockedRows] = useState<Record<string, JarvisMemoryFeedItem>>({});
  const [unlockedPurpose, setUnlockedPurpose] = useState<MemoryPurpose | null>(null);
  const [error, setError] = useState('');
  const sorted = useMemo(() => [...props.rows].sort((a, b) => b.created_at.localeCompare(a.created_at)), [props.rows]);
  const privateRows = sorted.filter((row) => row.tier === 'sensitive' || row.private);
  const normalRows = sorted.filter((row) => row.tier === 'normal' && !row.private);

  const run = async (key: string, action: () => Promise<JarvisMemoryActionResult>) => {
    setWorking(key); setError('');
    try {
      const result = await action();
      if (result.eventId) setUndoById((current) => ({ ...current, [key]: result.eventId! }));
      await props.onRefresh?.();
    } catch {
      setError('Ye memory action abhi complete nahi hua. Data delete nahi maana gaya.');
    } finally { setWorking(''); }
  };
  const undo = async (key: string) => {
    const eventId = undoById[key]; if (!eventId) return;
    setWorking(key); setError('');
    try {
      await props.onUndo(eventId);
      setUndoById((current) => { const next = { ...current }; delete next[key]; return next; });
      await props.onRefresh?.();
    } catch { setError('Undo available nahi hua; current memory state nahi badli.'); }
    finally { setWorking(''); }
  };
  const unlock = async () => {
    const purpose = purposeText.trim() as MemoryPurpose;
    if (!PURPOSES.includes(purpose)) { setError('Purpose ko exact type karo: plan_workout, day_status, medicine_reminder, budget, ya ask.'); return; }
    setWorking('unlock'); setError('');
    try {
      const revealed = await props.onUnlockPurpose(purpose);
      setUnlockedRows(Object.fromEntries(revealed.filter((row) => row.tier === 'sensitive' || row.private).map((row) => [row.id, row])));
      setUnlockedPurpose(purpose);
      setPurposeText('');
    } catch { setError('Is purpose ke liye private memory nahi khul saki.'); }
    finally { setWorking(''); }
  };

  const lockPrivate = () => { setUnlockedRows({}); setUnlockedPurpose(null); };
  const rowCard = (original: JarvisMemoryFeedItem) => {
    const row = unlockedRows[original.id] ?? original;
    const isPrivate = row.tier === 'sensitive' || row.private;
    const locked = isPrivate && !unlockedRows[original.id];
    const key = `row:${row.id}`;
    const undoEvent = undoById[key] ?? row.undo_event_id;
    return <article className={`h1-memory-row${locked ? ' is-locked' : ''}`} key={row.id}>
      <div className="h1-memory-row-main">
        <div className="h1-memory-row-top">
          <span className="h1-memory-kind">{locked ? 'Private · locked' : isPrivate ? `Private · ${unlockedPurpose ?? 'unlocked'}` : row.kind}</span>
          <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleDateString()}</time>
        </div>
        {locked ? <>
          <strong className="h1-memory-locked-title">Private memory</strong>
          <p className="h1-memory-muted">T2 · Typed purpose ke bina title aur text hidden hain.</p>
        </> : <>
          <strong>{row.title || 'Saved memory'}</strong>
          {row.body && <p>{row.body}</p>}
        </>}
        <small className="h1-memory-why">{locked ? 'Source: Amit ki chat · details locked' : `${row.source} · ${Math.round(row.confidence * 100)}% · ${row.why}`}</small>
      </div>
      <div className="h1-memory-actions">
        {undoEvent ? <button type="button" disabled={working === key || props.busy} onClick={() => void undo(key)}>Undo</button> : <>
          <button type="button" disabled={!!working || props.busy} onClick={() => void run(key, () => props.onForget(row.id))}>Forget</button>
          {!locked && !isPrivate && <button type="button" disabled={!!working || props.busy} onClick={() => void run(key, () => props.onPin(row.id, !row.pinned))}>{row.pinned ? 'Unpin' : 'Pin'}</button>}
          {!locked && !isPrivate && <button type="button" disabled={!!working || props.busy} onClick={() => void run(key, () => props.onMakePrivate(row.id))}>Private</button>}
        </>}
      </div>
    </article>;
  };

  return <section className="h1-jarvis-memory" aria-labelledby="h1-jarvis-memory-title">
    <header className="h1-memory-heading">
      <div><h3 id="h1-jarvis-memory-title">Jarvis ne yaad kiya</h3><p>Chat se bani memories. Control tumhare haath mein.</p></div>
      <span className={`h1-memory-status status-${props.status}`} role="status">{props.status === 'connected' ? 'Connected' : props.status === 'khaali' ? 'Khaali' : props.status === 'error' ? 'Error' : 'Disabled'}</span>
    </header>
    {error && <p className="h1-memory-error" role="alert">{error}</p>}
    {privateRows.length > 0 && <div className="h1-memory-unlock">
      <label htmlFor="h1-memory-purpose">Private details unlock karne ke liye purpose type karo</label>
      <div><input id="h1-memory-purpose" value={purposeText} onChange={(event) => setPurposeText(event.target.value)} placeholder="e.g. budget" autoComplete="off" /><button type="button" disabled={!!working || props.busy} onClick={() => void unlock()}>Unlock</button></div>
      {unlockedPurpose && <button type="button" disabled={!!working} onClick={lockPrivate}>Lock private details</button>}
    </div>}
    <div className="h1-memory-feed-list">
      {normalRows.map(rowCard)}
      {privateRows.map(rowCard)}
      {!sorted.length && <p className="h1-memory-muted">Abhi Jarvis ne koi memory save nahi ki.</p>}
    </div>
  </section>;
}
