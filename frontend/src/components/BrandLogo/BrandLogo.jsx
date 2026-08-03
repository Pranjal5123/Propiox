/**
 * Propiox real-estate CRM brand mark — vector, theme-aware, no external image dependency.
 */
export default function BrandLogo({
  compact = false,
  themeMode = 'light',
  className = '',
  onClick,
  /** When the logo sits inside a labeled control (e.g. nav home button), hide it from the a11y tree. */
  ariaHidden = false,
  role = 'img',
  'aria-label': ariaLabel = 'Propiox Real Estate CRM',
}) {
  const dark = themeMode === 'dark';
  const ink = dark ? '#E8EAF0' : '#0f172a';
  const muted = dark ? '#8B8FA8' : '#64748b';
  const accent = dark ? '#00D4AA' : '#0d9488';
  const accentDeep = dark ? '#6C63FF' : '#0f766e';

  const mark = (
    <div
      style={{
        width: compact ? 36 : 40,
        height: compact ? 36 : 40,
        borderRadius: '8px',
        overflow: 'hidden',
        background: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '3px',
        border: dark ? '1px solid rgba(255, 255, 255, 0.15)' : '1px solid rgba(0, 0, 0, 0.08)',
        boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
        transition: 'all 0.3s ease',
      }}
      className="brand-logo-container"
    >
      <img
        src="/EP_LOGO.jpeg"
        alt="Propiox Logo"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
        }}
      />
    </div>
  );

  const a11y = ariaHidden
    ? { 'aria-hidden': true }
    : { role, 'aria-label': ariaLabel };

  if (compact) {
    return (
      <span className={className} onClick={onClick} {...a11y} style={{ display: 'inline-flex', lineHeight: 0 }}>
        {mark}
      </span>
    );
  }

  return (
    <span
      className={className}
      onClick={onClick}
      {...a11y}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 12,
        lineHeight: 1.15,
        userSelect: 'none',
      }}
    >
      {mark}
      <span style={{ display: 'flex', flexDirection: 'column', textAlign: 'left' }}>
        <span style={{ fontWeight: 700, fontSize: 17, letterSpacing: '-0.02em', color: ink }}>Propiox</span>
        <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: muted }}>
          Real Estate CRM
        </span>
      </span>
    </span>
  );
}

