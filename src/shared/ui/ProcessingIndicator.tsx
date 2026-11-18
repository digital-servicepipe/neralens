export function ProcessingIndicator({ label = 'Обработка…' }: { label?: string }) {
  return (
    <div className="processing-indicator">
      <svg className="processing-logo" viewBox="0 0 32 32" aria-hidden="true">
        <circle className="processing-ring" cx="13.5" cy="13.5" r="7.5" fill="none" stroke="currentColor" strokeWidth="3" />
        <path d="M19.4 19.4 26 26" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
        <circle className="processing-dot" cx="12.3" cy="12.1" r="2.2" fill="currentColor" />
        <path className="processing-plus" d="M22.5 6.5h5M25 4v5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.4" />
      </svg>
      <p className="processing-label">{label}</p>
    </div>
  );
}