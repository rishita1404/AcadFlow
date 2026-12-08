import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

/**
 * Clean content section separated by whitespace and thin dividers instead of bordered cards.
 */
export function Section({ title, description, actions, children, divider = true, style }) {
  return (
    <section
      style={{
        marginBottom: 'var(--space-8)',
        paddingBottom: divider ? 'var(--space-6)' : 0,
        borderBottom: divider ? '1px solid var(--border)' : 'none',
        ...style,
      }}
    >
      {(title || actions) && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: 'var(--space-3)',
            marginBottom: 'var(--space-4)',
          }}
        >
          <div>
            {title && (
              <h2
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: 19,
                  fontWeight: 600,
                  color: 'var(--ink-900)',
                  margin: 0,
                }}
              >
                {title}
              </h2>
            )}
            {description && (
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '4px 0 0' }}>
                {description}
              </p>
            )}
          </div>
          {actions && <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Collapsible disclosure for secondary information ("Show more" / accordion).
 */
export function ShowMore({ label = 'Show details', defaultOpen = false, children, style }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ ...style }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          background: 'transparent',
          border: 'none',
          padding: '6px 2px',
          cursor: 'pointer',
          fontSize: 13,
          fontWeight: 600,
          color: 'var(--accent)',
          fontFamily: 'var(--font-sans)',
        }}
      >
        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        {label}
      </button>
      {open && <div style={{ marginTop: 'var(--space-3)' }}>{children}</div>}
    </div>
  );
}

export default Section;
