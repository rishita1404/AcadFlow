import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

/**
 * Standard page header: optional breadcrumbs, serif H1, 1-line description,
 * optional "Last updated" stamp, and top-right primary action(s).
 * Uses a clean bottom divider instead of a heavy card wrapper.
 */
export default function PageHeader({
  title,
  description,
  badge,
  breadcrumbs,
  actions,
  lastUpdated,
  style,
}) {
  return (
    <header
      style={{
        paddingBottom: 'var(--space-5)',
        marginBottom: 'var(--space-6)',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        flexWrap: 'wrap',
        gap: 'var(--space-4)',
        ...style,
      }}
    >
      <div style={{ minWidth: 0, flex: '1 1 420px' }}>
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav
            aria-label="Breadcrumb"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              color: 'var(--text-muted)',
              marginBottom: 'var(--space-2)',
            }}
          >
            {breadcrumbs.map((bc, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <span key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {idx > 0 && <ChevronRight size={12} aria-hidden="true" />}
                  {bc.to && !isLast ? (
                    <Link
                      to={bc.to}
                      style={{
                        color: 'var(--text-muted)',
                        textDecoration: 'none',
                        fontWeight: 500,
                      }}
                    >
                      {bc.label}
                    </Link>
                  ) : (
                    <span style={{ color: isLast ? 'var(--ink-900)' : 'var(--text-muted)', fontWeight: isLast ? 600 : 500 }}>
                      {bc.label}
                    </span>
                  )}
                </span>
              );
            })}
          </nav>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          <h1
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: 28,
              fontWeight: 600,
              color: 'var(--ink-900)',
              margin: 0,
              lineHeight: 1.2,
            }}
          >
            {title}
          </h1>
          {badge}
        </div>

        {(description || lastUpdated) && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-3)',
              flexWrap: 'wrap',
              marginTop: 6,
              fontSize: 13,
              color: 'var(--text-muted)',
            }}
          >
            {description && <span>{description}</span>}
            {description && lastUpdated && <span aria-hidden="true">·</span>}
            {lastUpdated && (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Last updated: <strong style={{ color: 'var(--text)', fontWeight: 600 }}>{lastUpdated}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {actions && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          {actions}
        </div>
      )}
    </header>
  );
}
