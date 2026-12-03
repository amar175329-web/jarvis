import { useEffect, useRef, useState } from 'react';
import { shouldRelockOnStatus } from '../ownerLockPolicy';
import { notesFilesApi } from '../../../features/core-workspace/memory/src/api-client';
import { classifySensitivity } from '../../../features/core-workspace/task-manager/src/sensitivity.mjs';
import { JarvisMemoryNotice } from './JarvisMemoryNotice';

type Msg = { id: number; who: 'me' | 'ai'; text: string; notices?: string[] };
type UploadedAttachment = { id: string; storage_ref: string; file_name: string; mime_type: string; size_bytes: number };

function parseMemoryNotice(raw: string): { state: 'saved' | 'private' | 'asked'; label?: string } {
  const trimmed = raw.trim();
  if (/^yaad rakha\s*\(private\)$/i.test(trimmed)) return { state: 'private' };
  const savedMatch = /^yaad rakha(?::\s*(.+))?$/i.exec(trimmed);
  if (savedMatch) return { state: 'saved', ...(savedMatch[1] ? { label: savedMatch[1].trim() } : {}) };
  return { state: 'asked', label: trimmed };
}

const ALLOWED_ATTACH_MIMES = new Set([
  'text/plain', 'text/markdown', 'application/pdf', 'image/png', 'image/jpeg', 'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const EXT_TO_MIME: Record<string, string> = {
  txt: 'text/plain', md: 'text/markdown', pdf: 'application/pdf',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function resolveAllowedMime(file: File): string | null {
  if (file.type && ALLOWED_ATTACH_MIMES.has(file.type)) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXT_TO_MIME[ext] ?? null;
}

const PRIVATE_TIER_MARKER = /\b(?:t2|t3|private|confidential|personal)\b/i;

function isPrivateAttachment(file: File, promptText: string): boolean {
  const combined = `${file.name} ${promptText}`.trim();
  if (!combined) return false;
  if (PRIVATE_TIER_MARKER.test(combined)) return true;
  return classifySensitivity(combined).sensitive;
}

// One AI message that "types" itself, smoothly rendering chunks with completion class.
function AiMessage({ text, onTick }: { text: string; onTick: () => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= text.length) return;
    const step = text.length - n > 30 ? 4 : 1;
    const t = setTimeout(() => setN((v) => Math.min(v + step, text.length)), 18);
    return () => clearTimeout(t);
  }, [n, text]);
  useEffect(onTick, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className={'msg ai' + (n >= text.length ? ' done' : '')}>{text.slice(0, n)}</div>;
}

// The thread, the text box and the three buttons. Same markup and classes as the approved UI.
export function Chat({
  onUnauthorized,
  initialThreadId,
  showHeaderBar = false,
  onNewChat,
  resetNonce = 0,
}: {
  onUnauthorized?: () => void;
  initialThreadId?: string | null;
  showHeaderBar?: boolean;
  onNewChat?: () => void;
  resetNonce?: number;
} = {}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [value, setValue] = useState('');
  const [rec, setRec] = useState(false);
  const [threadId, setThreadId] = useState<string | null>(initialThreadId ?? null);
  const [loadingThread, setLoadingThread] = useState(true);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [cloudConfirm, setCloudConfirm] = useState<{ text: string; file: File } | null>(null);
  const [uploading, setUploading] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);
  const prevResetNonce = useRef(resetNonce);

  const scrollDown = () => { if (thread.current) thread.current.scrollTop = thread.current.scrollHeight; };
  useEffect(scrollDown, [msgs, cloudConfirm]);
  const first = useRef(true);
  useEffect(() => { // grow the box up to ~5 lines (not on first render: the CSS decides the starting height, as in the approved UI)
    if (first.current) { first.current = false; return; }
    const el = input.current; if (!el) return;
    el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  }, [value]);

  // Click suggestions in HomePage to fill input
  useEffect(() => {
    const handleSuggestion = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest('.suggestion');
      if (target?.textContent) {
        setValue(target.textContent);
        input.current?.focus();
      }
    };
    document.addEventListener('click', handleSuggestion);
    return () => document.removeEventListener('click', handleSuggestion);
  }, []);

  async function loadUserThreadAndMessages(canceledRef = { current: false }, requestedThreadId?: string | null) {
    setLoadingThread(true);
    try {
      let activeId: string | undefined = requestedThreadId || undefined;
      if (!activeId) {
        const listRes = await fetch('/api/chat/threads.list', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ limit: 10 }),
        });
        if (shouldRelockOnStatus(listRes.status)) { onUnauthorized?.(); return; }
        if (!listRes.ok || canceledRef.current) return;
        const listData = await listRes.json();
        if (listData?.ok && Array.isArray(listData.data?.threads) && listData.data.threads.length > 0) {
          activeId = listData.data.threads[0].id;
        }
      }
      if (!activeId || canceledRef.current) {
        if (!canceledRef.current) {
          setThreadId(null);
          setMsgs([]);
        }
        return;
      }
      setThreadId(activeId);
      setMsgs([]);

      const msgRes = await fetch('/api/chat/messages.list', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ thread_id: activeId, limit: 50 }),
      });
      if (shouldRelockOnStatus(msgRes.status)) { onUnauthorized?.(); return; }
      if (!msgRes.ok || canceledRef.current) return;
      const msgData = await msgRes.json();
      if (msgData?.ok && Array.isArray(msgData.data?.messages) && msgData.data.messages.length > 0) {
        setMsgs(msgData.data.messages.map((m: any) => ({
          id: nextId.current++,
          who: m.role === 'user' ? 'me' : 'ai',
          text: m.content,
        })));
      }
    } catch {
      // Fallback gracefully
    } finally {
      if (!canceledRef.current) setLoadingThread(false);
    }
  }

  useEffect(() => {
    const canceledRef = { current: false };
    void loadUserThreadAndMessages(canceledRef, initialThreadId);
    return () => { canceledRef.current = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialThreadId]);

  const add = (who: Msg['who'], text: string) => setMsgs((m) => [...m, { id: nextId.current++, who, text }]);

  const handleNewChat = () => {
    setThreadId(null);
    setMsgs([]);
    setValue('');
    setPendingFile(null);
    setCloudConfirm(null);
    setLoadingThread(false);
    onNewChat?.();
    input.current?.focus();
  };

  useEffect(() => {
    if (resetNonce !== prevResetNonce.current) {
      prevResetNonce.current = resetNonce;
      handleNewChat();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetNonce]);

  async function ensureThread(): Promise<string | null> {
    if (threadId) return threadId;
    const createRes = await fetch('/api/chat/threads.create', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Main Chat' }),
    });
    if (shouldRelockOnStatus(createRes.status)) {
      onUnauthorized?.();
      return null;
    }
    const createData = await createRes.json();
    const tid = createData?.data?.thread?.id ?? crypto.randomUUID();
    setThreadId(tid);
    return tid;
  }

  async function uploadAttachment(selectedFile: File): Promise<UploadedAttachment> {
    if (selectedFile.size > 10 * 1024 * 1024) {
      throw new Error('File 10 MB se chhoti honi chahiye.');
    }
    const mime = resolveAllowedMime(selectedFile);
    if (!mime) {
      throw new Error('Sirf txt, md, pdf, png, jpg, csv, ya docx file attach ho sakti hai.');
    }
    const signed = await notesFilesApi.uploadUrl({
      name: selectedFile.name,
      mime,
      size_bytes: selectedFile.size,
      confirmed: true,
    });
    const putRes = await fetch(signed.upload.url, {
      method: signed.upload.method,
      headers: signed.upload.headers,
      body: selectedFile,
    });
    if (!putRes.ok) throw new Error('Storage upload reject ho gaya.');
    const digest = await crypto.subtle.digest('SHA-256', await selectedFile.arrayBuffer());
    const sha256 = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    await notesFilesApi.completeUpload({ id: signed.id, sha256, confirmed: true });
    return {
      id: signed.id,
      storage_ref: `files/${signed.id}`,
      file_name: selectedFile.name,
      mime_type: mime,
      size_bytes: selectedFile.size,
    };
  }

  const dispatchSend = async (rawText: string, attachedFile: File | null, cloudApproved: boolean) => {
    const trimmed = rawText.trim();
    if (!trimmed && !attachedFile) return;

    // Private attachment guard: ask cloud confirmation ONLY when classified private/T2/T3.
    if (attachedFile && !cloudApproved && isPrivateAttachment(attachedFile, trimmed)) {
      setCloudConfirm({ text: trimmed, file: attachedFile });
      return;
    }

    setUploading(true);
    setCloudConfirm(null);
    let uploadedAttachments: UploadedAttachment[] | undefined;
    let uploadErrorMsg: string | null = null;
    if (attachedFile) {
      try {
        const ref = await uploadAttachment(attachedFile);
        uploadedAttachments = [ref];
      } catch (err) {
        uploadErrorMsg = err instanceof Error ? err.message : 'Storage/permission uplabdh nahi hai.';
      } finally {
        setPendingFile(null);
      }
    }

    if (uploadErrorMsg) {
      add('ai', `File upload nahi ho payi (${attachedFile?.name ?? 'file'}): ${uploadErrorMsg}`);
      if (!trimmed) {
        setUploading(false);
        return;
      }
    }

    const displayText = uploadedAttachments && attachedFile
      ? (trimmed ? `[${attachedFile.name}]\n${trimmed}` : `Attached: ${attachedFile.name}`)
      : trimmed;
    const sendText = trimmed || `Attached file: ${attachedFile?.name ?? 'file'}`;

    add('me', displayText);
    setValue('');
    input.current?.focus();

    try {
      const activeThreadId = await ensureThread();
      if (!activeThreadId) return;
      const sendRes = await fetch('/api/chat/messages.send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          thread_id: activeThreadId,
          text: sendText,
          ...(uploadedAttachments ? { attachments: uploadedAttachments } : {}),
        }),
      });
      if (shouldRelockOnStatus(sendRes.status)) {
        onUnauthorized?.();
        return;
      }
      const sendData = await sendRes.json();
      if (!sendRes.ok || !sendData.ok) {
        const errCode = sendData?.error?.code;
        const errMsg = errCode === 'kill_switch_on'
          ? 'Kill switch ON hai, main kuch nahi kar raha.'
          : (sendData?.error?.message || 'Message bhejne mein samasya aayi.');
        add('ai', errMsg);
        return;
      }

      // Honest status: until server/gateway forwards image bytes to a vision model, never guess or claim "private".
      if (uploadedAttachments?.some((att) => att.mime_type.startsWith('image/'))) {
        add('ai', 'Mujhe image abhi dikh nahi rahi (sirf naam mila)');
        return;
      }

      const aiMsgId = nextId.current++;
      setMsgs((m) => [...m, { id: aiMsgId, who: 'ai', text: '' }]);

      const streamRes = await fetch('/api/chat/messages.stream', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ thread_id: activeThreadId, message_id: sendData.data.message_id }),
      });
      if (shouldRelockOnStatus(streamRes.status)) {
        onUnauthorized?.();
        return;
      }

      if (!streamRes.ok || !streamRes.body) {
        setMsgs((m) => m.map((msg) => msg.id === aiMsgId ? { ...msg, text: 'Stream shuru nahi ho saka.' } : msg));
        return;
      }

      const reader = streamRes.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      let hasError = false;
      while (true) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        buffer += decoder.decode(chunk, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';
        for (const block of blocks) {
          for (const line of block.split('\n')) {
            if (!line.startsWith('data:')) continue;
            try {
              const frame = JSON.parse(line.slice(5).trim());
              if (frame.type === 'chat.message.delta' && typeof frame.text === 'string') {
                if (hasError) {
                  accumulated = frame.text;
                  hasError = false;
                } else {
                  accumulated += frame.text;
                }
                setMsgs((m) => m.map((msg) => msg.id === aiMsgId ? { ...msg, text: accumulated } : msg));
              } else if (frame.type === 'chat.message.error') {
                hasError = true;
                const codeMsg = frame.code === 'kill_switch_on'
                  ? 'Kill switch ON hai, main kuch nahi kar raha.'
                  : (frame.code === 'needs_model' || frame.code === 'unconfigured')
                    ? 'Model set nahi hai. Settings mein model slot configure karein.'
                    : (frame.code === 'provider_error')
                      ? 'Model service se jawab nahi mila. Main is error ko safe tareeke se rok raha hoon.'
                      : `Error: ${frame.code}`;
                accumulated = codeMsg;
                setMsgs((m) => m.map((msg) => msg.id === aiMsgId ? { ...msg, text: accumulated } : msg));
              } else if (frame.type === 'chat.memory.notice' && Array.isArray(frame.notices)) {
                const safeNotices = frame.notices
                  .filter((n: unknown): n is string => typeof n === 'string' && n.trim().length > 0)
                  .slice(0, 4);
                if (safeNotices.length) {
                  setMsgs((m) => m.map((msg) => msg.id === aiMsgId ? { ...msg, notices: safeNotices } : msg));
                }
              }
            } catch {
              // Ignore partial or unparseable frames
            }
          }
        }
      }
      if (!accumulated) {
        setMsgs((m) => m.map((msg) => msg.id === aiMsgId ? { ...msg, text: 'Jawab prapt nahi hua.' } : msg));
      }
    } catch {
      add('ai', 'Network samasya: response prapt nahi hua.');
    } finally {
      setUploading(false);
    }
  };

  const send = () => {
    if (uploading) return;
    if (cloudConfirm) {
      const answer = value.trim().toLowerCase();
      if (answer === 'haan' || answer === 'han' || answer === 'yes') {
        setValue('');
        void dispatchSend(cloudConfirm.text, cloudConfirm.file, true);
        return;
      }
      if (answer === 'nahi' || answer === 'no') {
        setValue('');
        setCloudConfirm(null);
        add('ai', 'Theek hai, attachment cloud par nahi bheja gaya.');
        return;
      }
    }
    void dispatchSend(value, pendingFile, false);
  };

  const canSend = !uploading && (Boolean(value.trim()) || Boolean(pendingFile));

  return (
    <>
      {showHeaderBar && (
        <div className="chat-page-bar">
          <span className="chat-page-status">{loadingThread ? 'Chat load ho rahi hai...' : (threadId ? 'Chalu chat' : 'Naya chat')}</span>
          <button type="button" className="chat-new-btn" onClick={handleNewChat} disabled={uploading}>
            + Naya chat
          </button>
        </div>
      )}
      <div className={'chat-thread' + (msgs.length || loadingThread ? ' on' : '')} id="chat-thread" aria-live="polite" ref={thread}>
        {loadingThread && msgs.length === 0 && <p className="chat-loading" role="status">Chat load ho rahi hai...</p>}
        {!loadingThread && showHeaderBar && msgs.length === 0 && <p className="chat-empty-hint">Nayi baatcheet shuru karein...</p>}
        {msgs.map((m) => m.who === 'me'
          ? <div key={m.id} className="msg me">{m.text}</div>
          : (
            <div key={m.id} className="msg-ai-group">
              <AiMessage text={m.text} onTick={scrollDown} />
              {m.notices?.map((notice, idx) => {
                const parsed = parseMemoryNotice(notice);
                return <JarvisMemoryNotice key={`${m.id}-notice-${idx}`} state={parsed.state} label={parsed.label} />;
              })}
            </div>
          ))}
      </div>
      <div className="chat-bottom-dock">
        {cloudConfirm && (
          <div className="chat-cloud-confirm" role="alertdialog" aria-label="Cloud model confirmation">
            <p>Yeh attachment private hai aur abhi local model uplabdh nahi hai. <strong>Ise cloud model par bhejun? (haan/nahi)</strong></p>
            <div className="chat-cloud-actions">
              <button type="button" className="chat-cloud-yes" disabled={uploading} onClick={() => void dispatchSend(cloudConfirm.text, cloudConfirm.file, true)}>Haan</button>
              <button type="button" className="chat-cloud-no" disabled={uploading} onClick={() => { setCloudConfirm(null); add('ai', 'Theek hai, attachment cloud par nahi bheja gaya.'); }}>Nahi</button>
            </div>
          </div>
        )}
        {pendingFile && (
          <div className="chat-attach-bar" aria-label="Selected attachment">
            <span className="chat-attach-chip">
              <span className="chat-attach-name">{pendingFile.name}</span>
              <button
                type="button"
                className="chat-attach-remove"
                aria-label="Remove attachment"
                disabled={uploading}
                onClick={() => { setPendingFile(null); setCloudConfirm(null); }}
              >
                ×
              </button>
            </span>
          </div>
        )}
        <div className="chat-compose" onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) input.current?.focus(); }}>
          <span className="spark t-blue"><svg className="i " aria-hidden="true"><use href="#i-spark" /></svg></span>
          <textarea id="chat-input" rows={1} placeholder={uploading ? 'Upload ho raha hai...' : 'Talk to Jarvis...'} aria-label="Message Jarvis" enterKeyHint="send" autoComplete="off" spellCheck={true} ref={input}
            value={value} onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
          <button className="compose-tool t-blue" title="Attach" aria-label="Attach file" type="button" disabled={uploading} onClick={() => file.current?.click()}><svg className="i " aria-hidden="true"><use href="#i-plus" /></svg></button>
          <button className={'compose-tool t-violet' + (rec ? ' rec' : '')} title="Voice" aria-label="Voice input" type="button" onClick={() => setRec((r) => !r)}><svg className="i " aria-hidden="true"><use href="#i-mic" /></svg></button>
          <button className={'send' + (canSend ? ' ready' : '')} id="send-btn" type="button" aria-label="Send" disabled={!canSend} onClick={send}><svg className="i " aria-hidden="true"><use href="#i-send" /></svg></button>
          <input
            type="file"
            hidden
            ref={file}
            accept=".txt,.md,.pdf,.png,.jpg,.jpeg,.csv,.docx"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setPendingFile(f);
                setCloudConfirm(null);
                e.target.value = '';
                input.current?.focus();
              }
            }}
          />
        </div>
      </div>
    </>
  );
}
