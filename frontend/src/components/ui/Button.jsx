import { forwardRef } from 'react';

const variants = {
  primary: {
    background: 'var(--accent)',
    color: 'var(--on-dark)',
    border: 'none',
    '--hover-bg': 'var(--accent-hover)',
    '--hover-color': 'var(--on-dark)',
  },
  secondary: {
    background: 'var(--surface)',
    color: 'var(--text)',
    border: '1px solid var(--border)',
    '--hover-bg': 'var(--bg)',
    '--hover-color': 'var(--ink-900)',
  },
  text: {
    background: 'transparent',
    color: 'var(--accent)',
    border: 'none',
    '--hover-bg': 'var(--bg)',
    '--hover-color': 'var(--accent-hover)',
  },
  ghost: {
    background: 'transparent',
    color: 'var(--text-muted)',
    border: 'none',
    '--hover-bg': 'var(--bg)',
    '--hover-color': 'var(--ink-900)',
  },
  danger: {
    background: 'var(--crit-bg)',
    color: 'var(--crit-fg)',
    border: '1px solid var(--crit-fg)',
    '--hover-bg': 'var(--crit-fg)',
    '--hover-color': 'var(--on-dark)',
  },
};

const activeVariant = {
  background: 'var(--ink-900)',
  color: 'var(--on-dark)',
  border: '1px solid var(--ink-900)',
  '--hover-bg': 'var(--ink-800)',
  '--hover-color': 'var(--on-dark)',
};

const sizes = {
  sm: { fontSize: 13, padding: '6px 14px', height: 32 },
  md: { fontSize: 14, padding: '9px 20px', height: 40 },
  lg: { fontSize: 15, padding: '12px 28px', height: 48 },
};

const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    disabled = false,
    loading = false,
    active = false,
    icon,
    iconRight,
    children,
    style,
    type = 'button',
    onMouseEnter,
    onMouseLeave,
    ...rest
  },
  ref
) {
  const v = active ? activeVariant : (variants[variant] || variants.primary);
  const s = sizes[size] || sizes.md;
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-pressed={active || undefined}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        cursor: isDisabled ? 'not-allowed' : 'pointer',
        borderRadius: 'var(--radius-pill)',
        fontWeight: 600,
        fontFamily: 'var(--font-sans)',
        lineHeight: 1,
        transition: 'background 0.15s, color 0.15s, opacity 0.15s, box-shadow 0.15s',
        opacity: isDisabled ? 0.55 : 1,
        whiteSpace: 'nowrap',
        textDecoration: 'none',
        ...v,
        ...s,
        ...style,
      }}
      onMouseEnter={(e) => {
        if (!isDisabled) {
          e.currentTarget.style.background = v['--hover-bg'];
          e.currentTarget.style.color = v['--hover-color'];
        }
        if (onMouseEnter) onMouseEnter(e);
      }}
      onMouseLeave={(e) => {
        if (!isDisabled) {
          e.currentTarget.style.background = v.background;
          e.currentTarget.style.color = v.color;
        }
        if (onMouseLeave) onMouseLeave(e);
      }}
      {...rest}
    >
      {loading ? <Spinner size={14} /> : icon}
      {children}
      {!loading && iconRight}
    </button>
  );
});

export default Button;

function Spinner({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ animation: 'spin 0.8s linear infinite' }} aria-hidden="true">
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" strokeDasharray="40" strokeDashoffset="10" />
    </svg>
  );
}
