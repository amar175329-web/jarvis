import { useState } from 'react';
import { inspectUrl } from '../src/url-policy.mjs';
import './url-discover.css';
export function UrlDiscoverPage() {
  const [input, setInput] = useState('');
  const [result, setResult] = useState<ReturnType<typeof inspectUrl> | null>(null);
  return <section className="d3-url" aria-labelledby="d3-url-title"><header className="d3-heading"><div><span className="d3-eyebrow">CUSTOMIZE / S11</span><h2 id="d3-url-title">URL Discover</h2><p>Local URL preview only. The supplied site is never opened or fetched.</p></div><span className="d3-pill">L0 / no network</span></header>
    <form className="d3-panel d3-url-form" onSubmit={(event) => { event.preventDefault(); setResult(inspectUrl(input)); }}><label htmlFor="d3-url-input">Paste a URL</label><input id="d3-url-input" type="url" value={input} onChange={(event) => setInput(event.target.value)} placeholder="https://www.spotify.com" maxLength={2048} required /><button type="submit">Inspect locally</button><small>HTTP/HTTPS only. URLs containing credentials, query strings, fragments or private/local hosts are rejected.</small></form>
    {result && <section className="d3-panel d3-url-result" aria-live="polite">{result.ok ? <><span className="d3-safe">Safe URL syntax</span><h3>{result.host}</h3><p>Provider candidate: <strong>{result.provider ?? 'No known match'}</strong></p><p>Normalized: <code>{result.url}</code></p><small>Fetched: No. Redirects followed: No. External request count: 0.</small></> : <><span className="d3-unsafe">Rejected</span><h3>URL not accepted</h3><p>Reason code: <code>{result.code}</code></p><small>No network request was made.</small></>}</section>}
  </section>;
}
