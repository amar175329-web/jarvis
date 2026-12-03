import './jarvis-memory-notice.css';

export type JarvisMemoryNoticeProps = {
  state: 'saved' | 'private' | 'asked' | 'skipped' | 'error';
  label?: string;
};

/** Compact chat notice. Private memory labels must never contain its title/body. */
export function JarvisMemoryNotice({ state, label }: JarvisMemoryNoticeProps) {
  if (state === 'skipped' || state === 'error') return null;
  const text = state === 'private'
    ? 'Yaad rakha (private)'
    : state === 'asked'
      ? (label || 'Mera ek andaza hai — kya ise yaad rakhun?')
      : `Yaad rakha${label ? `: ${label}` : ''}`;
  return <div className={`jarvis-memory-notice notice-${state}`} role="status" aria-live="polite">{text}</div>;
}
