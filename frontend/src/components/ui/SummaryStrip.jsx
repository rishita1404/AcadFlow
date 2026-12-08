/**
 * Horizontal strip of at most 4 summary figures separated by vertical dividers.
 * Replaces grids of separate KPI boxes.
 */
export default function SummaryStrip({ items = [], style }) {
  const capped = items.slice(0, 4);
  if (capped.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="Summary metrics"
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${capped.length}, minmax(0, 1fr))`,
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-input)',
        marginBottom: 'var(--space-6)',
        overflow: 'hidden',
        ...style,
      }}
    >
      {capped.map((item, idx) => (
        <div
          key={item.label || idx}
          style={{
            padding: '14px 20px',
            borderLeft: idx > 0 ? '1px solid var(--border)' : 'none',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              color: 'var(--text-muted)',
            }}
          >
            {item.label}
          </div>
          <div
            style={{
              fontSize: 22,
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
              color: item.color || 'var(--ink-900)',
              lineHeight: 1.25,
            }}
          >
            {item.value}
          </div>
          {item.hint && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{item.hint}</div>
          )}
        </div>
      ))}
    </div>
  );
}
