import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { noticeApi } from '../../api/endpoints.js';
import { resolveApiBaseUrl } from '../../api/client.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import { formatShortDate } from '../../utils/format.js';
import { openExternalUrl } from '../../utils/nativeFiles.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SummaryStrip from '../../components/ui/SummaryStrip.jsx';
import Drawer from '../../components/ui/Drawer.jsx';
import Button from '../../components/ui/Button.jsx';
import { Skeleton, EmptyState, ErrorState } from '../../components/ui/Skeleton.jsx';
import { selectStyle } from '../../styles/pageStyles.js';
import { AlertCircle, FileText, ExternalLink, X } from 'lucide-react';

function resolveNoticeAttachmentUrl(link) {
  if (!link) return '';
  if (/^https?:\/\//i.test(link)) return link;
  if (link.startsWith('/')) {
    const apiBase = resolveApiBaseUrl();
    if (/^https?:\/\//i.test(apiBase)) {
      try {
        return `${new URL(apiBase).origin}${link}`;
      } catch {
        return link;
      }
    }
  }
  return link;
}

function isPdfAttachment(link) {
  if (!link) return false;
  const clean = link.split('?')[0].toLowerCase();
  return clean.includes('/notices/files/') || clean.endsWith('.pdf');
}

function getAttachmentDisplayName(link) {
  if (!link) return 'Attached Document';
  const raw = link.split('?')[0].split('/').pop() || 'document.pdf';
  // Strip 10-char hex UUID prefix added by /notices/upload (e.g. a1b2c3d4e5_name.pdf)
  return raw.replace(/^[0-9a-f]{10}_/i, '');
}

export default function StudentNotices() {
  const isMobile = useIsMobile();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const filterCat = searchParams.get('cat') || 'all';
  const filterUnread = searchParams.get('unread') === '1';
  const openTitleParam = searchParams.get('title') || '';
  const [selectedNotice, setSelectedNotice] = useState(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState('');
  const [pdfPreviewState, setPdfPreviewState] = useState('idle'); // 'idle' | 'loading' | 'ready' | 'error'

  const setParam = (key, val, defaultVal = '') => {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      if (!val || val === defaultVal) p.delete(key);
      else p.set(key, val);
      return p;
    }, { replace: true });
  };

  const { data: notices = [], isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ['student-notices'],
    queryFn: () => noticeApi.getMyNotices().then(r => r.data),
  });

  const markSeenMutation = useMutation({
    mutationFn: (id) => noticeApi.markSeen(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-notices'] });
      qc.invalidateQueries({ queryKey: ['student-notices-home'] });
    },
  });

  useEffect(() => {
    if (!openTitleParam || !Array.isArray(notices) || notices.length === 0) return;
    const match = notices.find(
      (n) => (n.title || '').trim().toLowerCase() === openTitleParam.trim().toLowerCase()
    );
    if (match) {
      setSelectedNotice(match);
      if (!match.seen) markSeenMutation.mutate(match.id);
      setParam('title', '');
    }
  }, [openTitleParam, notices]);

  useEffect(() => {
    let cancelled = false;
    let createdUrl = '';
    const link = selectedNotice?.link;

    if (!link || !isPdfAttachment(link) || isMobile) {
      setPdfPreviewUrl('');
      setPdfPreviewState('idle');
      return () => {};
    }

    setPdfPreviewState('loading');
    setPdfPreviewUrl('');

    fetch(resolveNoticeAttachmentUrl(link))
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load PDF');
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        const pdfBlob = blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
        createdUrl = URL.createObjectURL(pdfBlob);
        setPdfPreviewUrl(createdUrl);
        setPdfPreviewState('ready');
      })
      .catch(() => {
        if (!cancelled) setPdfPreviewState('error');
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [selectedNotice?.id, selectedNotice?.link, isMobile]);

  if (isLoading) return <Skeleton lines={6} />;
  if (error) return <ErrorState message={error?.response?.data?.detail || error.message} retry={() => window.location.reload()} />;

  const activeAll = notices.filter(n => n.status !== 'archived' && n.status !== 'withdrawn');
  const unreadTotal = activeAll.filter(n => !n.seen).length;
  const urgentTotal = activeAll.filter(n => n.urgent).length;

  let filtered = activeAll;
  if (filterCat !== 'all') filtered = filtered.filter(n => (n.category || '').toLowerCase() === filterCat);
  if (filterUnread) filtered = filtered.filter(n => !n.seen);
  const sorted = [...filtered].sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0));

  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined;

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">Notices</h1>
          <div className="mob-reg-sub">
            {activeAll.length} active · {unreadTotal} unread{urgentTotal > 0 ? ` · ${urgentTotal} urgent` : ''}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8, margin: '12px 0 8px' }}>
          <select
            aria-label="Filter notices by category"
            value={filterCat}
            onChange={(e) => setParam('cat', e.target.value, 'all')}
            className="mob-select"
          >
            <option value="all">All categories</option>
            <option value="form">Form</option>
            <option value="event">Event / Hackathon</option>
            <option value="exam">Exam</option>
            <option value="placement">Placement</option>
            <option value="general">General</option>
          </select>
          <button
            type="button"
            onClick={() => setParam('unread', filterUnread ? '' : '1')}
            className={`mob-seg-btn ${filterUnread ? 'is-active' : ''}`}
          >
            Unread
          </button>
        </div>

        <div className="mob-reg-list">
          {sorted.length === 0 ? (
            <div className="mob-empty">No notices match the selected filter.</div>
          ) : (
            sorted.map((notice) => (
              <div
                key={notice.id}
                role="button"
                tabIndex={0}
                className={`mob-reg-row ${!notice.seen ? 'is-highlight' : ''}`}
                onClick={() => { setSelectedNotice(notice); if (!notice.seen) markSeenMutation.mutate(notice.id); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedNotice(notice);
                    if (!notice.seen) markSeenMutation.mutate(notice.id);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>
                    {notice.title}
                  </span>
                  {notice.urgent && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, fontWeight: 700, color: 'var(--crit-fg)', flexShrink: 0 }}>
                      <AlertCircle size={13} /> Urgent
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 14, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.45 }}>
                  {notice.body?.length > 110 ? `${notice.body.slice(0, 110)}…` : notice.body}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, color: 'var(--text-muted)', marginTop: 6 }}>
                  <span>{notice.sender_name} · {formatShortDate(notice.created_at)}</span>
                  {notice.link && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>
                      <FileText size={12} /> {isPdfAttachment(notice.link) ? 'PDF' : 'Link'}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {selectedNotice && (
          <div className="mob-sheet-backdrop" onClick={() => setSelectedNotice(null)}>
            <div className="mob-sheet" role="dialog" aria-label={selectedNotice.title} onClick={(e) => e.stopPropagation()}>
              <div className="mob-sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 19, margin: 0, color: 'var(--ink-900)' }}>
                  {selectedNotice.title}
                </h2>
                <button type="button" onClick={() => setSelectedNotice(null)} className="mob-icon-btn" aria-label="Close">
                  <X size={18} />
                </button>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
                From {selectedNotice.sender_name} · {formatShortDate(selectedNotice.created_at)}
              </div>
              {selectedNotice.link && (
                <a
                  href={resolveNoticeAttachmentUrl(selectedNotice.link)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.preventDefault();
                    openExternalUrl(resolveNoticeAttachmentUrl(selectedNotice.link));
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--accent)',
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-input)',
                    padding: '8px 12px',
                    marginBottom: 12,
                    textDecoration: 'none',
                  }}
                >
                  <FileText size={14} />
                  {isPdfAttachment(selectedNotice.link)
                    ? `View PDF: ${getAttachmentDisplayName(selectedNotice.link)}`
                    : selectedNotice.link}
                  <ExternalLink size={12} />
                </a>
              )}
              <div style={{ fontSize: 15, color: 'var(--ink-900)', lineHeight: 1.6, whiteSpace: 'pre-wrap', paddingBottom: 16, borderBottom: '1px solid var(--border)' }}>
                {selectedNotice.body}
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                <button type="button" className="mob-btn-secondary" style={{ flex: 1 }} onClick={() => setSelectedNotice(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', paddingBottom: 'var(--space-8)' }}>
      <PageHeader
        title="Notices & Announcements"
        description="Direct announcements and institutional updates with automatic deadline sync."
        lastUpdated={lastUpdated}
        actions={(
          <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
            <select
              aria-label="Filter notices by category"
              value={filterCat}
              onChange={e => setParam('cat', e.target.value, 'all')}
              style={selectStyle}
            >
              <option value="all">All Categories</option>
              <option value="form">Form</option>
              <option value="event">Event / Hackathon</option>
              <option value="exam">Exam</option>
              <option value="placement">Placement</option>
              <option value="general">General</option>
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text)', cursor: 'pointer', fontWeight: 500 }}>
              <input
                type="checkbox"
                checked={filterUnread}
                onChange={e => setParam('unread', e.target.checked ? '1' : '')}
              />
              Unread only
            </label>
          </div>
        )}
      />

      <SummaryStrip
        items={[
          { label: 'Active Notices', value: activeAll.length },
          { label: 'Unread', value: unreadTotal, color: unreadTotal > 0 ? 'var(--accent)' : 'var(--text)' },
          { label: 'Urgent', value: urgentTotal, color: urgentTotal > 0 ? 'var(--crit-fg)' : 'var(--text)' },
        ]}
      />

      {sorted.length === 0 ? (
        <EmptyState title="No notices" message="No notices match the selected filter." />
      ) : (
        <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', background: 'var(--surface)', overflow: 'hidden' }}>
          {sorted.map((notice, idx) => (
            <div
              key={notice.id}
              role="button"
              tabIndex={0}
              onClick={() => { setSelectedNotice(notice); if (!notice.seen) markSeenMutation.mutate(notice.id); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedNotice(notice);
                  if (!notice.seen) markSeenMutation.mutate(notice.id);
                }
              }}
              style={{
                padding: '16px 20px',
                borderTop: idx > 0 ? '1px solid var(--border)' : 'none',
                borderLeft: notice.urgent ? '4px solid var(--crit-fg)' : 'none',
                background: notice.seen ? 'var(--surface)' : 'var(--bg)',
                cursor: 'pointer',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 'var(--space-4)',
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 4 }}>
                  {!notice.seen && (
                    <span aria-label="Unread" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)', display: 'inline-block' }} />
                  )}
                  <strong style={{ fontFamily: 'var(--font-serif)', fontSize: 16, color: 'var(--ink-900)' }}>
                    {notice.title}
                  </strong>
                  {notice.urgent && (
                    <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 8px', background: 'var(--crit-bg)', color: 'var(--crit-fg)', borderRadius: 'var(--radius-pill)' }}>
                      URGENT
                    </span>
                  )}
                  <span style={{
                    fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 'var(--radius-pill)',
                    textTransform: 'uppercase', background: 'var(--bg)', color: 'var(--text-muted)', border: '1px solid var(--border)',
                  }}>
                    {notice.category || 'General'}
                  </span>
                  {notice.link && (
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4,
                      fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 'var(--radius-pill)',
                      background: 'var(--bg)', color: 'var(--accent)', border: '1px solid var(--border)',
                    }}>
                      <FileText size={11} /> {isPdfAttachment(notice.link) ? 'PDF Attached' : 'Link'}
                    </span>
                  )}
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 6px', lineHeight: 1.5 }}>
                  {notice.body?.length > 160 ? `${notice.body.slice(0, 160)}…` : notice.body}
                </p>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  From: <strong style={{ color: 'var(--text)' }}>{notice.sender_name}</strong> · {notice.created_at?.slice(0, 10)}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <Button variant="text" size="sm" onClick={(e) => { e.stopPropagation(); setSelectedNotice(notice); if (!notice.seen) markSeenMutation.mutate(notice.id); }}>
                  Read →
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail drawer */}
      <Drawer
        open={!!selectedNotice}
        onClose={() => setSelectedNotice(null)}
        title={selectedNotice?.title || 'Notice'}
        width={500}
      >
        {selectedNotice && (
          <div>
            <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
              <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 'var(--radius-pill)', background: 'var(--bg)', color: 'var(--text-muted)', border: '1px solid var(--border)', textTransform: 'uppercase' }}>
                {selectedNotice.category || 'General'}
              </span>
              {selectedNotice.urgent && <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 'var(--radius-pill)', background: 'var(--crit-bg)', color: 'var(--crit-fg)' }}>Urgent</span>}
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
              Issued by <strong style={{ color: 'var(--text)' }}>{selectedNotice.sender_name}</strong> on {selectedNotice.created_at?.slice(0, 10)}
            </p>
            {selectedNotice.link && (
              <div style={{ marginBottom: 'var(--space-4)' }}>
                <a
                  href={pdfPreviewUrl || resolveNoticeAttachmentUrl(selectedNotice.link)}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--accent)',
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-input)',
                    padding: '8px 12px',
                    textDecoration: 'none',
                  }}
                >
                  <FileText size={15} />
                  <span>
                    {isPdfAttachment(selectedNotice.link)
                      ? `Open Attached PDF: ${getAttachmentDisplayName(selectedNotice.link)}`
                      : `Open Link: ${selectedNotice.link}`}
                  </span>
                  <ExternalLink size={13} />
                </a>
                {isPdfAttachment(selectedNotice.link) && pdfPreviewState === 'loading' && (
                  <div style={{ marginTop: 10, padding: 16, border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', background: 'var(--bg)', fontSize: 13, color: 'var(--text-muted)' }}>
                    Loading PDF preview…
                  </div>
                )}
                {isPdfAttachment(selectedNotice.link) && pdfPreviewState === 'ready' && pdfPreviewUrl && (
                  <div style={{ marginTop: 10, border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', overflow: 'hidden', background: 'var(--bg)' }}>
                    <iframe
                      title={`Attachment: ${getAttachmentDisplayName(selectedNotice.link)}`}
                      src={pdfPreviewUrl}
                      style={{ width: '100%', height: 340, border: 'none', display: 'block' }}
                    />
                  </div>
                )}
                {isPdfAttachment(selectedNotice.link) && pdfPreviewState === 'error' && (
                  <div style={{ marginTop: 10, padding: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', background: 'var(--bg)', fontSize: 12, color: 'var(--text-muted)' }}>
                    Inline preview unavailable. Click <strong>Open Attached PDF</strong> above to view it in a new tab.
                  </div>
                )}
              </div>
            )}
            <div style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.7, whiteSpace: 'pre-wrap', paddingBottom: 'var(--space-6)', borderBottom: '1px solid var(--border)' }}>
              {selectedNotice.body}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
              <Button variant="secondary" onClick={() => setSelectedNotice(null)}>Close</Button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
