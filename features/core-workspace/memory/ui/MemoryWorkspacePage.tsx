import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import registryUrl from '../../../../self/registry/units.json?url';
import {
  memoryApi, notesFilesApi, projectsApi,
  type MemoryItem, type MemoryListPage, type MemoryStats, type Sections,
  type WorkspaceFile, type WorkspaceNote, type WorkspaceProject,
} from '../src/api-client';
import { taskApi, type Task } from '../../task-manager/src/api-client';
import { MemoryGraphCanvas } from './MemoryGraphCanvas';
import { graphLinksAdapter, type GraphRegionLink, type GraphViewport } from './graph-links';
import type { RegistryItem, GraphEdge, GraphNode } from './graph-model';
import {
  capVisibleNodes, filterGraphNodes, linkedNormalItems, MEMORY_PAGE_SIZE, NODE_ZOOM_THRESHOLD, REGIONS, toMemoryNode, toNoteNode,
  toProjectNode, toRegistryNode, toTaskNode, virtualListWindow,
} from './graph-model';
import './memory-workspace.css';

type Tab = 'memory' | 'notes' | 'files' | 'projects';
type MemoryMode = 'graph' | 'list';
type SettledSource<T> = { value: T | null; error: string };
const emptySections = <T,>(): Sections<T> => ({ normal: [], private: [], counts: { normal: 0, private: 0 } });

async function loadRegistry(): Promise<RegistryItem[]> {
  const response = await fetch(registryUrl, { cache: 'no-cache' });
  if (!response.ok) throw new Error('Registry unavailable');
  const rows = await response.json() as RegistryItem[];
  return Array.isArray(rows) ? rows : [];
}

function VirtualNodeList({ items, onSelect, selectedId }: {
  items: GraphNode[]; onSelect: (id: string) => void; selectedId: string | null;
}) {
  const [scrollTop, setScrollTop] = useState(0);
  const itemHeight = 68;
  const viewportHeight = 340;
  const range = virtualListWindow(scrollTop, viewportHeight, itemHeight, items.length, 5);
  return <div className="mw-virtual-list" style={{ height: viewportHeight }} onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}>
    <div className="mw-virtual-spacer" style={{ height: range.totalHeight }}>
      {items.slice(range.start, range.end).map((item, index) => <button
        type="button" key={item.id}
        className={`mw-virtual-row${selectedId === item.id ? ' selected' : ''}`}
        style={{ top: range.offsetTop + index * itemHeight, height: itemHeight - 6 }}
        onClick={() => onSelect(item.id)}
      >
        <span className="mw-row-dot" />
        <span className="mw-virtual-copy"><b>{item.title}</b><small>{item.sourceLabel} · {item.regionId}</small><span>{item.detail}</span></span>
        <span className="mw-row-arrow" aria-hidden="true">›</span>
      </button>)}
    </div>
    {!items.length && <p className="mw-empty-inline">Is filter mein abhi normal entries nahi hain.</p>}
  </div>;
}

function PrivateCount({ count }: { count: number }) {
  return <div className="mw-private-count" aria-label={`${count} locked private items`}>
    <span aria-hidden="true">🔒</span><b>{count.toLocaleString('en-IN')}</b><small>Private · locked</small>
  </div>;
}

function RegionStrip({ nodes, privateCount, selected, onSelect }: {
  nodes: GraphNode[]; privateCount: number; selected: string; onSelect: (id: string) => void;
}) {
  const counts = new Map<string, number>();
  for (const node of nodes) counts.set(node.regionId, (counts.get(node.regionId) ?? 0) + 1);
  counts.set('private', privateCount);
  return <div className="mw-region-strip" aria-label="Memory regions">
    <span className="mw-region-caption">Normal: loaded · private: total</span>
    {REGIONS.map((region) => <button
      type="button" key={region.id}
      className={`mw-region-chip${selected === region.id ? ' active' : ''}${region.reserved ? ' reserved' : ''}${region.id === 'private' ? ' private' : ''}`}
      style={{ '--region-color': region.color } as CSSProperties}
      disabled={Boolean(region.reserved)}
      onClick={() => onSelect(region.id)}
    >
      {region.id === 'private' && <span aria-hidden="true">🔒 </span>}
      <span>{region.name}</span><b>{(counts.get(region.id) ?? 0).toLocaleString('en-IN')}</b>
    </button>)}
  </div>;
}

export function MemoryWorkspacePage() {
  const [tab, setTab] = useState<Tab>('memory');
  const [mode, setMode] = useState<MemoryMode>('graph');
  const [memoryRows, setMemoryRows] = useState<MemoryItem[]>([]);
  const [memoryPrivateCount, setMemoryPrivateCount] = useState(0);
  const [memoryTotal, setMemoryTotal] = useState(0);
  const [memoryStats, setMemoryStats] = useState<MemoryStats | null>(null);
  const [memoryOffset, setMemoryOffset] = useState(0);
  const [notes, setNotes] = useState<Sections<WorkspaceNote>>(emptySections);
  const [files, setFiles] = useState<Sections<WorkspaceFile>>(emptySections);
  const [projects, setProjects] = useState<Sections<WorkspaceProject>>(emptySections);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [registryRows, setRegistryRows] = useState<RegistryItem[]>([]);
  const [sourceErrors, setSourceErrors] = useState<string[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [regionClusters, setRegionClusters] = useState<GraphRegionLink[]>([]);
  const [linkCursor, setLinkCursor] = useState<string | null>(null);
  const [loadingMoreLinks, setLoadingMoreLinks] = useState(false);
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [nodePageOffset, setNodePageOffset] = useState(0);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [projectName, setProjectName] = useState('');
  const [projectGoal, setProjectGoal] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [privateRegionOpen, setPrivateRegionOpen] = useState(false);
  const [linksStatus, setLinksStatus] = useState<'mock' | 'api'>('mock');
  const [graphViewport, setGraphViewport] = useState<GraphViewport>({ x: 0, y: 0, width: 1254, height: 1254, zoom: 0.9 });

  const refresh = useCallback(async () => {
    setLoading(true); setError(''); setSourceErrors([]);
    const [m, n, f, p, t, r, s] = await Promise.allSettled([
      memoryApi.list(MEMORY_PAGE_SIZE, 0),
      notesFilesApi.notes(),
      notesFilesApi.files(),
      projectsApi.list(),
      taskApi.list(),
      loadRegistry(),
      memoryApi.stats(),
    ]);
    const warnings: string[] = [];
    if (m.status === 'fulfilled') {
      setMemoryRows(m.value.normal); setMemoryPrivateCount(m.value.private.length);
      setMemoryTotal(m.value.total); setMemoryOffset(m.value.normal.length + m.value.private.length);
    } else { warnings.push('Memory list load nahi hui.'); setMemoryRows([]); setMemoryPrivateCount(0); setMemoryTotal(0); setMemoryOffset(0); }
    if (n.status === 'fulfilled') setNotes(n.value); else { warnings.push('Notes source unavailable.'); setNotes(emptySections()); }
    if (f.status === 'fulfilled') setFiles(f.value); else { warnings.push('Files source unavailable.'); setFiles(emptySections()); }
    if (p.status === 'fulfilled') setProjects(p.value); else { warnings.push('Projects source unavailable.'); setProjects(emptySections()); }
    if (t.status === 'fulfilled') setTasks(t.value.tasks ?? []); else { warnings.push('Tasks source unavailable.'); setTasks([]); }
    if (r.status === 'fulfilled') setRegistryRows(r.value); else { warnings.push('Self registry source unavailable.'); setRegistryRows([]); }
    if (s.status === 'fulfilled') setMemoryStats(s.value); else { warnings.push('Private aggregate count unavailable.'); setMemoryStats(null); }
    setSourceErrors(warnings);
    setLoading(false);
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const loadMoreMemory = async () => {
    if (loadingMore || memoryOffset >= memoryTotal) return;
    setLoadingMore(true); setError('');
    try {
      const page: MemoryListPage = await memoryApi.list(MEMORY_PAGE_SIZE, memoryOffset);
      setMemoryRows((current) => [...current, ...page.normal]);
      setMemoryPrivateCount((current) => current + page.private.length);
      setMemoryOffset((current) => current + page.normal.length + page.private.length);
      setMemoryTotal(page.total);
      setMessage('Memory ka next page load ho gaya.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Aur memory load nahi hui.'); }
    finally { setLoadingMore(false); }
  };

  const graphNodes = useMemo(() => {
    const memoryNodes = memoryRows.map(toMemoryNode);
    const noteNodes = notes.normal.map(toNoteNode);
    const projectNodes = projects.normal.map(toProjectNode);
    const taskNodes = tasks.map(toTaskNode);
    const registryNodes = registryRows.map(toRegistryNode).filter((node): node is GraphNode => node !== null);
    return [...memoryNodes, ...noteNodes, ...projectNodes, ...taskNodes, ...registryNodes];
  }, [memoryRows, notes.normal, projects.normal, registryRows, tasks]);

  const privateCount = (memoryStats?.private_count ?? memoryPrivateCount) + (memoryStats?.files ?? files.counts.private) + notes.counts.private + projects.counts.private;
  const filteredNodes = useMemo(() => filterGraphNodes(graphNodes, search, regionFilter), [graphNodes, search, regionFilter]);
  const selectedNode = selectedNodeId ? graphNodes.find((node) => node.id === selectedNodeId) ?? null : null;
  const selectedRegion = selectedRegionId ? REGIONS.find((region) => region.id === selectedRegionId) ?? null : null;
  const linkedItems = useMemo(() => selectedNode
    ? linkedNormalItems(selectedNode.id, edges, graphNodes)
    : [], [edges, graphNodes, selectedNode]);

  useEffect(() => {
    const controller = new AbortController();
    // Debounce viewport movement so pan/zoom does not flood the future links endpoint.
    const timer = window.setTimeout(() => {
      const nodeLevel = Boolean(selectedNodeId) || graphViewport.zoom >= NODE_ZOOM_THRESHOLD;
      const selected = selectedNodeId
        ? [selectedNodeId]
        : nodeLevel ? capVisibleNodes(filteredNodes, nodePageOffset, 300).map((node) => node.id) : [];
      setLinkCursor(null);
      void graphLinksAdapter.load({
        viewport: graphViewport,
        nodeIds: selected,
        regionIds: nodeLevel
          ? []
          : REGIONS.filter((region) => !region.reserved && region.id !== 'private').map((region) => region.id),
        clusterBy: nodeLevel ? 'none' : 'region', limit: 300, cursor: null,
      }, controller.signal).then((page) => {
        setEdges(page.edges);
        setRegionClusters(page.clusters ?? []);
        setLinkCursor(page.nextCursor);
        setLinksStatus(page.source);
      }).catch(() => {
        if (!controller.signal.aborted) { setEdges([]); setRegionClusters([]); setLinkCursor(null); setLinksStatus('mock'); }
      });
    }, 100);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [filteredNodes, graphViewport, nodePageOffset, selectedNodeId]);

  const loadMoreLinks = async () => {
    if (!selectedNodeId || !linkCursor || loadingMoreLinks) return;
    setLoadingMoreLinks(true);
    try {
      const page = await graphLinksAdapter.load({
        viewport: graphViewport, nodeIds: [selectedNodeId], regionIds: [],
        clusterBy: 'none', limit: 300, cursor: linkCursor,
      });
      setEdges((current) => [...current, ...page.edges]);
      setLinkCursor(page.nextCursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Linked items ka next page load nahi hua.');
    } finally { setLoadingMoreLinks(false); }
  };

  const createMemory = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try { await memoryApi.remember({ title, text, kind: 'fact', confirmed: true }); setTitle(''); setText(''); await refresh(); setMessage('Memory save ho gayi.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Memory save nahi hui.'); }
    finally { setBusy(false); }
  };
  const createNote = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try { await notesFilesApi.createNote({ title: noteTitle, body_md: noteBody, confirmed: true }); setNoteTitle(''); setNoteBody(''); await refresh(); setMessage('Note save ho gaya.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Note save nahi hua.'); }
    finally { setBusy(false); }
  };
  const createProject = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try { await projectsApi.create({ name: projectName, goal: projectGoal, confirmed: true }); setProjectName(''); setProjectGoal(''); await refresh(); setMessage('Project save ho gaya.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Project save nahi hua.'); }
    finally { setBusy(false); }
  };
  const uploadFile = async (file?: File) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setError('File 10 MB se chhoti honi chahiye.'); return; }
    setBusy(true); setError('');
    try {
      const mime = file.type || 'application/octet-stream';
      const signed = await notesFilesApi.uploadUrl({ name: file.name, mime, size_bytes: file.size, confirmed: true });
      const uploaded = await fetch(signed.upload.url, { method: signed.upload.method, headers: signed.upload.headers, body: file });
      if (!uploaded.ok) throw new Error('Storage upload reject ho gaya.');
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      const sha256 = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');
      await notesFilesApi.completeUpload({ id: signed.id, sha256, confirmed: true });
      await refresh(); setMessage('File upload ho gayi; quarantine mein private rahegi.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'File upload nahi hui.'); }
    finally { setBusy(false); }
  };

  const selectNode = (id: string) => { setSelectedNodeId(id); setSelectedRegionId(null); };
  const selectRegion = (id: string) => {
    const region = REGIONS.find((item) => item.id === id);
    if (!region || region.tapAction === 'reserved') return;
    setSelectedNodeId(null);
    setSelectedRegionId(id);
    if (region.tapAction === 'show-private-count') { setPrivateRegionOpen(true); setRegionFilter('private'); }
    else setRegionFilter(region.id);
    setNodePageOffset(0);
  };
  const tabButton = (key: Tab, label: string) => <button type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label}</button>;
  const loadedCount = graphNodes.length;
  const canLoadMoreMemory = memoryOffset < memoryTotal;

  return <section className="page active s08-page mw-page" aria-labelledby="mw-title">
    <div className="s08-page-heading mw-heading"><div><h2 id="mw-title">Memory · Dimaag Graph</h2><p>Memory ke regions, asli entries aur available links — private details locked.</p></div><span className="mw-total-pill">{loadedCount.toLocaleString('en-IN')} loaded</span></div>
    <div className="s08-tabs mw-tabs" role="tablist" aria-label="Memory workspace">{tabButton('memory', 'Memory')}{tabButton('notes', 'Notes')}{tabButton('files', 'Files')}{tabButton('projects', 'Projects')}</div>
    {error && <div className="s08-alert" role="alert">{error}</div>}{message && <div className="s08-success" role="status">{message}</div>}
    {sourceErrors.length > 0 && <div className="mw-source-warning" role="status">Kuch sources load nahi hue: {sourceErrors.join(' · ')}</div>}
    {loading && <p className="s08-muted">Memory workspace load ho raha hai…</p>}

    {!loading && tab === 'memory' && <>
      <div className="mw-memory-toolbar">
        <div className="mw-mode-toggle" role="group" aria-label="Memory view">
          <button type="button" className={mode === 'graph' ? 'active' : ''} onClick={() => setMode('graph')}>Dimaag graph</button>
          <button type="button" className={mode === 'list' ? 'active' : ''} onClick={() => setMode('list')}>List-first</button>
        </div>
        <span className="mw-link-status">Links: {linksStatus === 'mock' ? 'adapter mock' : 'API'}</span>
      </div>
      <div className="mw-search-row">
        <label className="mw-search" htmlFor="mw-graph-search"><span aria-hidden="true">⌕</span><input id="mw-graph-search" value={search} onChange={(event) => { setSearch(event.target.value); setNodePageOffset(0); }} placeholder="Search loaded memories, people, tasks…" /></label>
        <select aria-label="Filter by region" value={regionFilter} onChange={(event) => { setRegionFilter(event.target.value); setSelectedRegionId(event.target.value === 'all' ? null : event.target.value); setSelectedNodeId(null); setNodePageOffset(0); }}>
          <option value="all">All regions</option>
          {REGIONS.filter((region) => !region.reserved).map((region) => <option value={region.id} key={region.id}>{region.name}</option>)}
        </select>
      </div>

      {mode === 'graph' ? <>
        <MemoryGraphCanvas
          nodes={filteredNodes}
          edges={edges}
          clusters={regionClusters}
          privateCount={privateCount}
          selectedNodeId={selectedNodeId}
          selectedRegionId={selectedRegionId}
          pageOffset={nodePageOffset}
          onNodeSelect={selectNode}
          onRegionSelect={selectRegion}
          onViewportChange={setGraphViewport}
        />
        <RegionStrip nodes={graphNodes} privateCount={privateCount} selected={regionFilter} onSelect={selectRegion} />
      </> : <VirtualNodeList items={filteredNodes} onSelect={selectNode} selectedId={selectedNodeId} />}

      {selectedNode && <section className="mw-detail-sheet" aria-label="Selected memory details">
        <header><div><span className="mw-sheet-kicker">{selectedNode.sourceLabel}</span><h3>{selectedNode.title}</h3></div><button type="button" onClick={() => setSelectedNodeId(null)} aria-label="Close details">×</button></header>
        <p>{selectedNode.detail || 'No extra details.'}</p>
        <div className="mw-linked-heading">Linked items <b>{linkedItems.length}</b></div>
        {linkedItems.length ? <ul>{linkedItems.map((item) => <li key={item.id}><span className={item.kind === 'guess' ? 'mw-link-dash' : 'mw-link-solid'} /><span>{item.title}</span><small>{item.detail}</small></li>)}</ul> : <p className="mw-no-links">Is entry ke links abhi load nahi hue. `entity_links` API CR pending hai; proximity ko link nahi maana gaya.</p>}
        {linkCursor && <button type="button" className="mw-inline-primary" onClick={() => void loadMoreLinks()} disabled={loadingMoreLinks}>{loadingMoreLinks ? 'Loading…' : 'Aur linked items'}</button>}
      </section>}
      {selectedRegion && selectedRegion.id !== 'private' && <section className="mw-detail-sheet" aria-label="Selected memory region">
        <header><div><span className="mw-sheet-kicker">{selectedRegion.source}</span><h3>{selectedRegion.name}</h3></div><button type="button" onClick={() => { setSelectedRegionId(null); setRegionFilter('all'); }} aria-label="Close region">×</button></header>
        <p>{selectedRegion.description}</p>
        <p className="mw-sheet-count">{graphNodes.filter((node) => node.regionId === selectedRegion.id).length.toLocaleString('en-IN')} normal items loaded in this region.</p>
        <button type="button" className="mw-inline-primary" onClick={() => setMode('list')}>Region list kholo</button>
      </section>}
      {privateRegionOpen && <section className="mw-private-sheet" aria-label="Private vault count">
        <header><span aria-hidden="true">🔒</span><b>Private tijori</b><button type="button" onClick={() => setPrivateRegionOpen(false)} aria-label="Close private count">×</button></header>
        <PrivateCount count={privateCount} />
        <p>Private entries ka text, title, ID, tags aur links yahan kabhi render nahi hote.</p>
      </section>}
      <div className="mw-pagination-row">
        <span>Memory rows: {memoryOffset.toLocaleString('en-IN')} / {memoryTotal.toLocaleString('en-IN')} · {filteredNodes.length.toLocaleString('en-IN')} filtered graph/list nodes</span>
        <div>
          {filteredNodes.length > 300 && <button type="button" onClick={() => setNodePageOffset((value) => value + 300)}>Aur nodes (300)</button>}
          {canLoadMoreMemory && <button type="button" disabled={loadingMore} onClick={() => void loadMoreMemory()}>{loadingMore ? 'Loading…' : 'Aur memory dikhao'}</button>}
        </div>
      </div>
      <p className="mw-pagination-note">Canvas ek frame mein max 300 nodes draw karta hai. Baaki loaded entries List-first, search, region filter aur “Aur nodes” se milti hain. Memory endpoint abhi offset-based hai; full keyset + cross-source search LEAD CR mein hai.</p>
      <form className="card mw-form" onSubmit={createMemory}><label htmlFor="mw-memory-title">New memory title (optional)</label><input id="mw-memory-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="Short title" /><label htmlFor="mw-memory-text">Kya yaad rakhna hai?</label><textarea id="mw-memory-text" value={text} onChange={(event) => setText(event.target.value)} maxLength={2000} rows={3} required placeholder="Hindi ya Hinglish mein likho…" /><button type="submit" disabled={busy || !text.trim()}>{busy ? 'Saving…' : 'Save memory'}</button><small>Private ya secret-classified content normal graph mein nahi aayega.</small></form>
    </>}

    {!loading && tab === 'notes' && <>
      <form className="card mw-form" onSubmit={createNote}><label htmlFor="mw-note-title">New note</label><input id="mw-note-title" value={noteTitle} onChange={(event) => setNoteTitle(event.target.value)} maxLength={200} required placeholder="Note title" /><label htmlFor="mw-note-body">Note</label><textarea id="mw-note-body" value={noteBody} onChange={(event) => setNoteBody(event.target.value)} rows={4} maxLength={100000} placeholder="Markdown ya Hinglish note…" /><button type="submit" disabled={busy || !noteTitle.trim()}>{busy ? 'Saving…' : 'Save note'}</button></form>
      <section className="card s08-card mw-list"><div className="card-head"><div className="card-title">Normal notes</div><span className="eyebrow">{notes.counts.normal} ITEMS</span></div>
        {notes.normal.length ? <ul className="s08-list">{notes.normal.map((item) => <li key={item.id}><span className="mw-dot" /><div className="mw-item-copy"><b>{item.title}</b><p>{item.body_md}</p></div></li>)}</ul> : <p className="s08-muted">Abhi notes empty hain.</p>}
        <p className="mw-pagination-note">Notes endpoint current response mein max 200 rows deta hai. Cursor/keyset paging ke liye LEAD CR required hai.</p>
      </section>
      <section className="card mw-private-card"><div><b>Private notes</b><small>Text hidden · count only</small></div><PrivateCount count={notes.counts.private} /></section>
    </>}

    {!loading && tab === 'files' && <>
      <section className="card mw-form"><label htmlFor="mw-file">Upload a file (max 10 MB)</label><input id="mw-file" type="file" onChange={(event) => void uploadFile(event.target.files?.[0])} disabled={busy} /><small>Files quarantine mein rahengi. Preview, OCR aur file text yahan show nahi hota.</small></section>
      <section className="card mw-list"><div className="card-head"><div className="card-title">Files</div><span className="eyebrow">{files.counts.private.toLocaleString('en-IN')} LOCKED</span></div><PrivateCount count={memoryStats?.files ?? files.counts.private} /><p className="mw-pagination-note">Files private by design. Existing list endpoint max 200 metadata placeholders tak limited hai; only count is rendered.</p></section>
    </>}

    {!loading && tab === 'projects' && <>
      <form className="card mw-form" onSubmit={createProject}><label htmlFor="mw-project-name">New project</label><input id="mw-project-name" value={projectName} onChange={(event) => setProjectName(event.target.value)} maxLength={120} required placeholder="Project name" /><label htmlFor="mw-project-goal">Goal</label><textarea id="mw-project-goal" value={projectGoal} onChange={(event) => setProjectGoal(event.target.value)} maxLength={1000} rows={3} placeholder="Goal / outcome" /><button type="submit" disabled={busy || !projectName.trim()}>{busy ? 'Saving…' : 'Create project'}</button></form>
      <section className="card mw-list"><div className="card-head"><div className="card-title">Normal projects</div><span className="eyebrow">{projects.counts.normal} ITEMS</span></div>
        {projects.normal.length ? <ul className="s08-list">{projects.normal.map((item) => <li key={item.id}><span className="mw-dot" /><div className="mw-item-copy"><b>{item.name}</b><small>{item.status}</small><p>{item.goal || item.next_step}</p></div></li>)}</ul> : <p className="s08-muted">Abhi projects empty hain.</p>}
        <p className="mw-pagination-note">Projects endpoint current response mein max 200 rows deta hai. Cursor/keyset paging ke liye LEAD CR required hai.</p>
      </section>
      <section className="card mw-private-card"><div><b>Private projects</b><small>Text hidden · count only</small></div><PrivateCount count={projects.counts.private} /></section>
    </>}
  </section>;
}
