import { useMemo, useState } from 'react';
import { ArrowUpDown, ArrowUp, ArrowDown, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { Skeleton, EmptyState } from './Skeleton.jsx';

/**
 * Full-featured data table: sticky header, sortable columns, search bar,
 * filter slot, pagination, row actions, empty state, and loading skeleton.
 */
export default function DataTable({
  columns = [],
  rows = [],
  loading = false,
  searchable = false,
  searchPlaceholder = 'Search...',
  searchValue,
  onSearchChange,
  filterSlot,
  pageSize = 15,
  paginated = true,
  emptyTitle = 'No records found',
  emptyMessage = 'Try adjusting your search or filters.',
  onRowClick,
  maxHeight,
  style,
}) {
  const [internalSearch, setInternalSearch] = useState('');
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);

  const query = searchValue !== undefined ? searchValue : internalSearch;
  const setQuery = (val) => {
    setPage(1);
    if (onSearchChange) onSearchChange(val);
    else setInternalSearch(val);
  };

  const filtered = useMemo(() => {
    if (!query || !query.trim()) return rows;
    const q = query.trim().toLowerCase();
    return rows.filter((row) =>
      columns.some((col) => {
        if (col.searchable === false) return false;
        const raw = col.sortValue ? col.sortValue(row) : row[col.key];
        return raw != null && String(raw).toLowerCase().includes(q);
      })
    );
  }, [rows, columns, query]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return filtered;
    return [...filtered].sort((a, b) => {
      const av = col.sortValue ? col.sortValue(a) : a[sortKey];
      const bv = col.sortValue ? col.sortValue(b) : b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      const cmp = String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filtered, columns, sortKey, sortDir]);

  const totalPages = paginated ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  const safePage = Math.min(page, totalPages);
  const visibleRows = paginated
    ? sorted.slice((safePage - 1) * pageSize, safePage * pageSize)
    : sorted;

  const handleSort = (key) => {
    setPage(1);
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 'var(--space-6)', border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', background: 'var(--surface)', ...style }}>
        <Skeleton lines={6} gap={12} />
      </div>
    );
  }

  return (
    <div style={{ ...style }}>
      {(searchable || filterSlot) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 'var(--space-3)',
            marginBottom: 'var(--space-3)',
          }}
        >
          {searchable && (
            <div style={{ position: 'relative', minWidth: 240, flex: '0 1 320px' }}>
              <Search
                size={15}
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="search"
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                style={{
                  width: '100%',
                  height: 36,
                  padding: '0 12px 0 34px',
                  borderRadius: 'var(--radius-input)',
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  fontSize: 13,
                  fontFamily: 'var(--font-sans)',
                }}
              />
            </div>
          )}
          {filterSlot && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
              {filterSlot}
            </div>
          )}
        </div>
      )}

      {sorted.length === 0 ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', background: 'var(--surface)' }}>
          <EmptyState title={emptyTitle} message={emptyMessage} />
        </div>
      ) : (
        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-input)',
            background: 'var(--surface)',
            overflowX: 'auto',
            overflowY: maxHeight ? 'auto' : 'visible',
            maxHeight: maxHeight || undefined,
          }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: 13,
              fontFamily: 'var(--font-sans)',
            }}
          >
            <thead>
              <tr>
                {columns.map((col) => {
                  const isSorted = sortKey === col.key;
                  const canSort = col.sortable !== false && col.key !== 'actions';
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      style={{
                        padding: '10px 14px',
                        textAlign: col.align || 'left',
                        fontWeight: 700,
                        fontSize: 11,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'var(--text-muted)',
                        background: 'var(--bg)',
                        borderBottom: '1px solid var(--border)',
                        whiteSpace: 'nowrap',
                        position: 'sticky',
                        top: 0,
                        zIndex: 2,
                      }}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            color: isSorted ? 'var(--ink-900)' : 'var(--text-muted)',
                            font: 'inherit',
                            textTransform: 'inherit',
                            letterSpacing: 'inherit',
                          }}
                        >
                          {col.label}
                          {isSorted ? (
                            sortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                          ) : (
                            <ArrowUpDown size={11} style={{ opacity: 0.45 }} />
                          )}
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row, i) => (
                <tr
                  key={row.key ?? row.id ?? i}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  style={{
                    borderBottom: i === visibleRows.length - 1 ? 'none' : '1px solid var(--border)',
                    cursor: onRowClick ? 'pointer' : 'default',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      style={{
                        padding: '11px 14px',
                        textAlign: col.align || 'left',
                        color: 'var(--text)',
                        fontVariantNumeric: col.numeric ? 'tabular-nums' : 'normal',
                        verticalAlign: 'middle',
                      }}
                    >
                      {col.render ? col.render(row[col.key], row) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {paginated && sorted.length > pageSize && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 'var(--space-3)',
            fontSize: 12,
            color: 'var(--text-muted)',
          }}
        >
          <span>
            Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sorted.length)} of {sorted.length}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 10px',
                borderRadius: 'var(--radius-pill)',
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--text)',
                cursor: safePage <= 1 ? 'not-allowed' : 'pointer',
                opacity: safePage <= 1 ? 0.5 : 1,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <span style={{ fontWeight: 600, color: 'var(--ink-900)', padding: '0 6px' }}>
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 10px',
                borderRadius: 'var(--radius-pill)',
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--text)',
                cursor: safePage >= totalPages ? 'not-allowed' : 'pointer',
                opacity: safePage >= totalPages ? 0.5 : 1,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
