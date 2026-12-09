import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Search, ExternalLink, Calendar, AlertCircle, X } from 'lucide-react';
import { circularsApi } from '../api/endpoints.js';
import { useAuth } from '../app/AuthContext.jsx';
import useIsMobile from '../hooks/useIsMobile.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Section } from '../components/ui/Section.jsx';
import Drawer from '../components/ui/Drawer.jsx';
import Button from '../components/ui/Button.jsx';

const CATEGORIES = [
  { value: '', label: 'All categories' },
  { value: 'academic', label: 'Academic' },
  { value: 'examination', label: 'Examination' },
  { value: 'event', label: 'Event' },
  { value: 'administrative', label: 'Administrative' },
  { value: 'holiday', label: 'Holiday' },
];

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function CircularsFeedPage() {
  const isMobile = useIsMobile();
  const { activeRole } = useAuth();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [category, setCategory] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(() => {
    const idParam = searchParams.get('id');
    return idParam ? Number(idParam) : null;
  });

  const canManage = activeRole === 'coordinator' || activeRole === 'admin';

  const { data: circulars = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['circulars-feed', category, dateFrom, dateTo, search],
    queryFn: () =>
      circularsApi
        .getFeed({
          ...(category ? { category } : {}),
          ...(dateFrom ? { date_from: dateFrom } : {}),
          ...(dateTo ? { date_to: dateTo } : {}),
          ...(search.trim() ? { q: search.trim() } : {}),
        })
        .then((r) => r.data),
  });

  const { data: detail } = useQuery({
    queryKey: ['circular-detail', selectedId],
    queryFn: async () => {
      const res = await circularsApi.getDetail(selectedId);
      qc.invalidateQueries({ queryKey: ['circulars-feed'] });
      return res.data;
    },
    enabled: Boolean(selectedId),
  });

  useEffect(() => {
    const idParam = searchParams.get('id');
    if (idParam) setSelectedId(Number(idParam));
  }, [searchParams]);

  const closeDrawer = () => {
    setSelectedId(null);
    if (searchParams.has('id')) {
      setSearchParams({}, { replace: true });
    }
  };

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
          <div>
            <h1 className="mob-reg-title">Official Circulars</h1>
            <div className="mob-reg-sub">Institutional announcements &amp; directives</div>
          </div>
          {canManage && (
            <Link to="/circulars/register" className="mob-btn-secondary" style={{ minHeight: 40, padding: '0 12px', flexShrink: 0 }}>
              Register
            </Link>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 130px', gap: 8, margin: '12px 0 8px' }}>
          <input
            type="search"
            aria-label="Search circulars"
            placeholder="Search circulars..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mob-input"
          />
          <select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)} className="mob-select">
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>

        <div className="mob-reg-list">
          {isLoading ? (
            <div className="mob-empty">Loading circulars...</div>
          ) : isError ? (
            <div className="mob-empty">
              Could not load circulars.{' '}
              <button type="button" onClick={() => refetch()} style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 700 }}>Retry</button>
            </div>
          ) : circulars.length === 0 ? (
            <div className="mob-empty">No official circulars found.</div>
          ) : (
            circulars.map((c) => (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                className={`mob-reg-row ${c.is_read === false ? 'is-highlight' : ''}`}
                onClick={() => setSelectedId(c.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(c.id); } }}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{c.title}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent)', flexShrink: 0 }}>
                    {c.category}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                  {c.circular_number || 'Circular'} · {fmtDate(c.effective_date || c.created_at)}
                </div>
              </div>
            ))
          )}
        </div>

        {selectedId && detail && (
          <div className="mob-sheet-backdrop" onClick={closeDrawer}>
            <div className="mob-sheet" role="dialog" aria-label={detail.title} onClick={(e) => e.stopPropagation()}>
              <div className="mob-sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, margin: 0 }}>{detail.title}</h2>
                <button type="button" className="mob-icon-btn" aria-label="Close" onClick={closeDrawer}>
                  <X size={18} />
                </button>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
                {detail.circular_number} · {fmtDate(detail.effective_date || detail.created_at)}
              </div>
              <div style={{ fontSize: 15, color: 'var(--ink-900)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {detail.body}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto', color: 'var(--text)' }}>
      <PageHeader
        title="Official Circulars"
        subtitle="Department-wise official announcements and institutional directives."
        actions={
          canManage ? (
            <Link to="/circulars/register" style={{ textDecoration: 'none' }}>
              <Button variant="primary" icon={<FileText size={15} />}>
                Circular Register
              </Button>
            </Link>
          ) : null
        }
      />

      {/* Filter Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 'var(--space-3)',
          alignItems: 'center',
          marginBottom: 'var(--space-5)',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 320 }}>
          <Search
            size={15}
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
            type="text"
            aria-label="Search circulars"
            placeholder="Search by title, number, or text…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={filterInputStyle({ paddingLeft: 34, width: '100%' })}
          />
        </div>

        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          style={filterInputStyle()}
        >
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>

        <input
          type="date"
          aria-label="Effective from date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          style={filterInputStyle()}
        />
        <input
          type="date"
          aria-label="Effective to date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          style={filterInputStyle()}
        />

        {(category || dateFrom || dateTo || search) && (
          <Button
            type="button"
            variant="text"
            size="sm"
            onClick={() => {
              setCategory('');
              setDateFrom('');
              setDateTo('');
              setSearch('');
            }}
          >
            Clear
          </Button>
        )}
      </div>

      <Section divider={false}>
        {isLoading ? (
          <div style={{ padding: 'var(--space-6) 0', color: 'var(--text-muted)', fontSize: 13 }}>
            Loading circulars…
          </div>
        ) : isError ? (
          <div style={{ padding: 'var(--space-6) 0', color: 'var(--crit-fg)', fontSize: 13 }}>
            <p style={{ margin: '0 0 8px' }}>Could not load circulars.</p>
            <Button variant="secondary" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : circulars.length === 0 ? (
          <div style={{ padding: 'var(--space-8) 0', color: 'var(--text-muted)', fontSize: 14 }}>
            No circulars match your current filters.
          </div>
        ) : (
          <div style={{ borderTop: '1px solid var(--border)' }}>
            {circulars.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  background: c.is_read ? 'transparent' : 'var(--surface)',
                  border: 'none',
                  borderBottom: '1px solid var(--border)',
                  padding: '14px 12px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 'var(--space-4)',
                  cursor: 'pointer',
                  fontFamily: 'var(--font-sans)',
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                    {!c.is_read && (
                      <span
                        title="Unread"
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: 'var(--accent)',
                          display: 'inline-block',
                        }}
                      />
                    )}
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: 'var(--ink-900)' }}>
                      {c.circular_number}
                    </span>
                    <span style={pillStyle(false)}>{c.category}</span>
                    {c.priority === 'important' && (
                      <span style={pillStyle(true)}>
                        <AlertCircle size={11} />
                        Important
                      </span>
                    )}
                    {c.is_updated && (
                      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--watch-fg)' }}>
                        Updated · {fmtDate(c.updated_at)}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: c.is_read ? 500 : 700, color: 'var(--ink-900)', marginBottom: 2 }}>
                    {c.title}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {c.body}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={12} />
                    {fmtDate(c.effective_date)}
                  </div>
                  <div style={{ marginTop: 4 }}>
                    {(c.departments || []).map((d) => d.code).join(', ')}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </Section>

      <Drawer
        open={Boolean(selectedId)}
        onClose={closeDrawer}
        title={detail ? `${detail.circular_number || 'Circular'} · ${detail.title}` : 'Circular'}
        width={540}
      >
        {!detail ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading circular…</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 12, color: 'var(--text-muted)' }}>
              <span style={pillStyle(false)}>{detail.category}</span>
              {detail.priority === 'important' && <span style={pillStyle(true)}>Important</span>}
              {detail.is_updated && (
                <span style={{ color: 'var(--watch-fg)', fontWeight: 600 }}>
                  Updated · {fmtDate(detail.updated_at)}
                </span>
              )}
            </div>

            <div style={{ fontSize: 12, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
              <div>Issued by: <strong style={{ color: 'var(--ink-900)' }}>{detail.sender_name}</strong></div>
              <div>Departments: {(detail.departments || []).map((d) => d.code).join(', ')}</div>
              <div>
                Effective: {fmtDate(detail.effective_date)}
                {detail.expires_at ? ` · Expires: ${fmtDate(detail.expires_at)}` : ''}
              </div>
            </div>

            <div
              style={{
                whiteSpace: 'pre-wrap',
                fontSize: 14,
                lineHeight: 1.6,
                color: 'var(--ink-900)',
              }}
            >
              {detail.body}
            </div>

            {detail.links && detail.links.length > 0 && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                  Attachments & Links
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {detail.links.map((lk, i) => (
                    <a
                      key={i}
                      href={lk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 13,
                        color: 'var(--accent)',
                        fontWeight: 600,
                        textDecoration: 'none',
                      }}
                    >
                      <ExternalLink size={13} />
                      <span>{lk.label}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}

function filterInputStyle(extra = {}) {
  return {
    height: 38,
    padding: '0 12px',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-input)',
    background: 'var(--surface)',
    color: 'var(--ink-900)',
    fontSize: 13,
    fontFamily: 'var(--font-sans)',
    ...extra,
  };
}

function pillStyle(important) {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    padding: '2px 8px',
    borderRadius: 'var(--radius-pill)',
    background: important ? 'var(--crit-bg)' : 'var(--bg)',
    border: `1px solid ${important ? 'var(--crit-fg)' : 'var(--border)'}`,
    color: important ? 'var(--crit-fg)' : 'var(--text-muted)',
    fontSize: 11,
    fontWeight: 600,
    textTransform: 'capitalize',
  };
}
