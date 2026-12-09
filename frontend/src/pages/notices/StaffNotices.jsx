import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Bell, Send, CheckCircle2, Clock, Trash2, AlertTriangle, X, Eye, RotateCw, Edit3, UserX } from 'lucide-react';
import Dialog from '../../components/ui/Dialog.jsx';
import Button from '../../components/ui/Button.jsx';
import { noticeApi } from '../../api/endpoints.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import { formatShortDate } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SummaryStrip from '../../components/ui/SummaryStrip.jsx';
import Skeleton from '../../components/Skeleton.jsx';

const CATEGORY_COLORS = {
  general: { bg: 'var(--bg)', text: 'var(--ink-900)', border: 'var(--border)' },
  form: { bg: 'var(--bg)', text: 'var(--accent)', border: 'var(--border)' },
  event: { bg: 'var(--ok-bg)', text: 'var(--on-dark)', border: 'var(--border)' },
  exam: { bg: 'var(--crit-bg)', text: 'var(--crit-fg)', border: 'var(--border)' },
  placement: { bg: 'var(--watch-bg)', text: 'var(--watch-fg)', border: 'var(--border)' },
  urgent: { bg: 'var(--crit-bg)', text: 'var(--crit-fg)', border: 'var(--border)' },
};

export default function StaffNotices() {
  const isMobile = useIsMobile();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState('sent'); // 'sent' | 'drafts'
  const [selectedNoticeId, setSelectedNoticeId] = useState(null);
  const [receiptFilter, setReceiptFilter] = useState('all'); // 'all' | 'unseen' | 'seen' | 'done'
  const [nudgeMessage, setNudgeMessage] = useState(null);
  const [unreadNoticeId, setUnreadNoticeId] = useState(null);
  const [correctionNotice, setCorrectionNotice] = useState(null);
  const [correctionTitle, setCorrectionTitle] = useState('');
  const [correctionBody, setCorrectionBody] = useState('');

  // Unread recipients query
  const { data: unreadData = { unread_recipients: [] }, isLoading: isLoadingUnread } = useQuery({
    queryKey: ['notice-unread', unreadNoticeId],
    queryFn: () => unreadNoticeId ? noticeApi.getUnread(unreadNoticeId).then(r => r.data) : Promise.resolve({ unread_recipients: [] }),
    enabled: !!unreadNoticeId,
  });

  // Correction mutation
  const correctionMutation = useMutation({
    mutationFn: ({ id, payload }) => noticeApi.sendCorrection(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['staff-notices'] });
      qc.invalidateQueries({ queryKey: ['student-notices'] });
      qc.invalidateQueries({ queryKey: ['student-notices-home'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      setCorrectionNotice(null);
      setCorrectionTitle('');
      setCorrectionBody('');
      setNudgeMessage('Correction notice published to original recipient snapshot!');
      setTimeout(() => setNudgeMessage(null), 4000);
    },
    onError: (err) => {
      alert(err.response?.data?.detail?.message || 'Failed to send correction notice.');
    },
  });

  // Fetch sent notices
  const { data: notices = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['staff-notices'],
    queryFn: () => noticeApi.list().then(r => r.data || []),
  });

  // Fetch recipients for selected notice (when drawer open)
  const { data: recipients = [], isLoading: isLoadingRecipients } = useQuery({
    queryKey: ['notice-recipients', selectedNoticeId, receiptFilter],
    queryFn: () =>
      selectedNoticeId
        ? noticeApi.getRecipients(selectedNoticeId, receiptFilter === 'all' ? null : receiptFilter).then(r => r.data || [])
        : Promise.resolve([]),
    enabled: !!selectedNoticeId,
  });

  // Nudge unseen mutation
  const nudgeMutation = useMutation({
    mutationFn: (id) => noticeApi.nudge(id),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['staff-notices'] });
      setNudgeMessage(`Successfully nudged ${res.data.nudged_count} unseen recipient(s)!`);
      setTimeout(() => setNudgeMessage(null), 4000);
    },
  });

  // Withdraw notice mutation
  const withdrawMutation = useMutation({
    mutationFn: (id) => noticeApi.withdraw(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['staff-notices'] });
      qc.invalidateQueries({ queryKey: ['student-notices'] });
      qc.invalidateQueries({ queryKey: ['student-notices-home'] });
      qc.invalidateQueries({ queryKey: ['student-tasks-list'] });
      qc.invalidateQueries({ queryKey: ['student-tasks'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      setSelectedNoticeId(null);
      alert('Notice has been withdrawn. Associated deadlines removed from student tasks.');
    },
  });

  const handleWithdraw = (id, title) => {
    if (window.confirm(`Are you sure you want to withdraw "${title}"? This will cancel all reminders and remove deadlines.`)) {
      withdrawMutation.mutate(id);
    }
  };

  const selectedNotice = notices.find(n => n.id === selectedNoticeId);

  // Summary Metrics calculations
  const totalSent = notices.length;
  const totalRecipients = notices.reduce((acc, n) => acc + (n.total_recipients || 0), 0);
  const totalSeen = notices.reduce((acc, n) => acc + (n.seen_count || 0), 0);
  const totalDone = notices.reduce((acc, n) => acc + (n.done_count || 0), 0);
  const overallSeenPct = totalRecipients > 0 ? Math.round((totalSeen / totalRecipients) * 100) : 0;
  const overallDonePct = totalRecipients > 0 ? Math.round((totalDone / totalRecipients) * 100) : 0;

  if (isLoading) {
    if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
          <div>
            <h1 className="mob-reg-title">Sent Notices</h1>
            <div className="mob-reg-sub">{totalSent} sent · {overallSeenPct}% seen · {overallDonePct}% done</div>
          </div>
          <Link to="/faculty/notices/compose" className="mob-btn-primary" style={{ minHeight: 40, padding: '0 12px', flexShrink: 0 }}>
            + Compose
          </Link>
        </div>

        {nudgeMessage && (
          <div className="mob-action-card" style={{ borderColor: 'var(--ok-fg)', color: 'var(--ok-fg)', fontSize: 14, fontWeight: 600 }}>
            {nudgeMessage}
          </div>
        )}

        <div className="mob-reg-list" style={{ marginTop: 8 }}>
          {notices.length === 0 ? (
            <div className="mob-empty">No notices sent yet.</div>
          ) : (
            notices.map((n) => (
              <div
                key={n.id}
                role="button"
                tabIndex={0}
                className="mob-reg-row"
                onClick={() => setSelectedNoticeId(n.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedNoticeId(n.id); } }}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{n.title}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: n.urgent ? 'var(--crit-fg)' : 'var(--accent)', flexShrink: 0 }}>
                    {n.urgent ? 'Urgent' : (n.category || 'General')}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                  {n.seen_count ?? 0}/{n.total_recipients ?? 0} seen · {n.done_count ?? 0} done · {formatShortDate(n.created_at)}
                </div>
              </div>
            ))
          )}
        </div>

        {selectedNotice && (
          <div className="mob-sheet-backdrop" onClick={() => setSelectedNoticeId(null)}>
            <div className="mob-sheet" role="dialog" aria-label={selectedNotice.title} onClick={(e) => e.stopPropagation()}>
              <div className="mob-sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, margin: 0 }}>{selectedNotice.title}</h2>
                <button type="button" className="mob-icon-btn" aria-label="Close" onClick={() => setSelectedNoticeId(null)}>
                  <X size={18} />
                </button>
              </div>
              <div style={{ fontSize: 14, color: 'var(--ink-900)', lineHeight: 1.5, marginBottom: 12 }}>
                {selectedNotice.body}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                <button
                  type="button"
                  className="mob-btn-primary"
                  disabled={nudgeMutation.isPending}
                  onClick={() => nudgeMutation.mutate(selectedNotice.id)}
                >
                  <Bell size={15} /> Nudge Unseen
                </button>
                <button
                  type="button"
                  className="mob-btn-secondary"
                  style={{ color: 'var(--crit-fg)', borderColor: 'var(--crit-fg)' }}
                  onClick={() => handleWithdraw(selectedNotice.id, selectedNotice.title)}
                >
                  <Trash2 size={15} /> Withdraw
                </button>
              </div>
              <div className="mob-reg-section-head" style={{ paddingTop: 4 }}>
                <h3 className="mob-reg-section-title">Recipients ({recipients.length})</h3>
              </div>
              <div className="mob-reg-list">
                {isLoadingRecipients ? (
                  <div className="mob-empty">Loading recipients...</div>
                ) : recipients.length === 0 ? (
                  <div className="mob-empty">No recipients found.</div>
                ) : (
                  recipients.slice(0, 30).map((r, idx) => (
                    <div key={r.user_id || idx} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{r.name || r.email}</span>
                      <span style={{ fontSize: 13, color: r.done ? 'var(--ok-fg)' : r.seen ? 'var(--accent)' : 'var(--text-muted)' }}>
                        {r.done ? 'Done' : r.seen ? 'Seen' : 'Unseen'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
      <div style={{ maxWidth: 1200, margin: '0 auto', paddingBottom: 40 }}>
        <Skeleton variant="title" width={340} height={36} />
        <Skeleton variant="text" width={280} height={18} style={{ marginTop: 8, marginBottom: 24 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
          <Skeleton variant="card" height={90} />
          <Skeleton variant="card" height={90} />
          <Skeleton variant="card" height={90} />
          <Skeleton variant="card" height={90} />
        </div>
      </div>
    );
  }

  if (isError) {
    if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
          <div>
            <h1 className="mob-reg-title">Sent Notices</h1>
            <div className="mob-reg-sub">{totalSent} sent · {overallSeenPct}% seen · {overallDonePct}% done</div>
          </div>
          <Link to="/faculty/notices/compose" className="mob-btn-primary" style={{ minHeight: 40, padding: '0 12px', flexShrink: 0 }}>
            + Compose
          </Link>
        </div>

        {nudgeMessage && (
          <div className="mob-action-card" style={{ borderColor: 'var(--ok-fg)', color: 'var(--ok-fg)', fontSize: 14, fontWeight: 600 }}>
            {nudgeMessage}
          </div>
        )}

        <div className="mob-reg-list" style={{ marginTop: 8 }}>
          {notices.length === 0 ? (
            <div className="mob-empty">No notices sent yet.</div>
          ) : (
            notices.map((n) => (
              <div
                key={n.id}
                role="button"
                tabIndex={0}
                className="mob-reg-row"
                onClick={() => setSelectedNoticeId(n.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedNoticeId(n.id); } }}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{n.title}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: n.urgent ? 'var(--crit-fg)' : 'var(--accent)', flexShrink: 0 }}>
                    {n.urgent ? 'Urgent' : (n.category || 'General')}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                  {n.seen_count ?? 0}/{n.total_recipients ?? 0} seen · {n.done_count ?? 0} done · {formatShortDate(n.created_at)}
                </div>
              </div>
            ))
          )}
        </div>

        {selectedNotice && (
          <div className="mob-sheet-backdrop" onClick={() => setSelectedNoticeId(null)}>
            <div className="mob-sheet" role="dialog" aria-label={selectedNotice.title} onClick={(e) => e.stopPropagation()}>
              <div className="mob-sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, margin: 0 }}>{selectedNotice.title}</h2>
                <button type="button" className="mob-icon-btn" aria-label="Close" onClick={() => setSelectedNoticeId(null)}>
                  <X size={18} />
                </button>
              </div>
              <div style={{ fontSize: 14, color: 'var(--ink-900)', lineHeight: 1.5, marginBottom: 12 }}>
                {selectedNotice.body}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                <button
                  type="button"
                  className="mob-btn-primary"
                  disabled={nudgeMutation.isPending}
                  onClick={() => nudgeMutation.mutate(selectedNotice.id)}
                >
                  <Bell size={15} /> Nudge Unseen
                </button>
                <button
                  type="button"
                  className="mob-btn-secondary"
                  style={{ color: 'var(--crit-fg)', borderColor: 'var(--crit-fg)' }}
                  onClick={() => handleWithdraw(selectedNotice.id, selectedNotice.title)}
                >
                  <Trash2 size={15} /> Withdraw
                </button>
              </div>
              <div className="mob-reg-section-head" style={{ paddingTop: 4 }}>
                <h3 className="mob-reg-section-title">Recipients ({recipients.length})</h3>
              </div>
              <div className="mob-reg-list">
                {isLoadingRecipients ? (
                  <div className="mob-empty">Loading recipients...</div>
                ) : recipients.length === 0 ? (
                  <div className="mob-empty">No recipients found.</div>
                ) : (
                  recipients.slice(0, 30).map((r, idx) => (
                    <div key={r.user_id || idx} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{r.name || r.email}</span>
                      <span style={{ fontSize: 13, color: r.done ? 'var(--ok-fg)' : r.seen ? 'var(--accent)' : 'var(--text-muted)' }}>
                        {r.done ? 'Done' : r.seen ? 'Seen' : 'Unseen'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: 40, textAlign: 'center', color: 'var(--crit-fg)' }}>
        <p>Failed to load notices.</p>
        <button
          onClick={() => refetch()}
          style={{
            padding: '10px 20px', background: 'var(--accent)', color: 'var(--on-dark)',
            border: 'none', borderRadius: 'var(--radius-pill)', cursor: 'pointer', fontWeight: 600,
            display: 'inline-flex', alignItems: 'center', gap: 6,
          }}
        >
          <RotateCw size={14} /> Retry
        </button>
      </div>
    );
  }

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
          <div>
            <h1 className="mob-reg-title">Sent Notices</h1>
            <div className="mob-reg-sub">{totalSent} sent · {overallSeenPct}% seen · {overallDonePct}% done</div>
          </div>
          <Link to="/faculty/notices/compose" className="mob-btn-primary" style={{ minHeight: 40, padding: '0 12px', flexShrink: 0 }}>
            + Compose
          </Link>
        </div>

        {nudgeMessage && (
          <div className="mob-action-card" style={{ borderColor: 'var(--ok-fg)', color: 'var(--ok-fg)', fontSize: 14, fontWeight: 600 }}>
            {nudgeMessage}
          </div>
        )}

        <div className="mob-reg-list" style={{ marginTop: 8 }}>
          {notices.length === 0 ? (
            <div className="mob-empty">No notices sent yet.</div>
          ) : (
            notices.map((n) => (
              <div
                key={n.id}
                role="button"
                tabIndex={0}
                className="mob-reg-row"
                onClick={() => setSelectedNoticeId(n.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedNoticeId(n.id); } }}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{n.title}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: n.urgent ? 'var(--crit-fg)' : 'var(--accent)', flexShrink: 0 }}>
                    {n.urgent ? 'Urgent' : (n.category || 'General')}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                  {n.seen_count ?? 0}/{n.total_recipients ?? 0} seen · {n.done_count ?? 0} done · {formatShortDate(n.created_at)}
                </div>
              </div>
            ))
          )}
        </div>

        {selectedNotice && (
          <div className="mob-sheet-backdrop" onClick={() => setSelectedNoticeId(null)}>
            <div className="mob-sheet" role="dialog" aria-label={selectedNotice.title} onClick={(e) => e.stopPropagation()}>
              <div className="mob-sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, margin: 0 }}>{selectedNotice.title}</h2>
                <button type="button" className="mob-icon-btn" aria-label="Close" onClick={() => setSelectedNoticeId(null)}>
                  <X size={18} />
                </button>
              </div>
              <div style={{ fontSize: 14, color: 'var(--ink-900)', lineHeight: 1.5, marginBottom: 12 }}>
                {selectedNotice.body}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                <button
                  type="button"
                  className="mob-btn-primary"
                  disabled={nudgeMutation.isPending}
                  onClick={() => nudgeMutation.mutate(selectedNotice.id)}
                >
                  <Bell size={15} /> Nudge Unseen
                </button>
                <button
                  type="button"
                  className="mob-btn-secondary"
                  style={{ color: 'var(--crit-fg)', borderColor: 'var(--crit-fg)' }}
                  onClick={() => handleWithdraw(selectedNotice.id, selectedNotice.title)}
                >
                  <Trash2 size={15} /> Withdraw
                </button>
              </div>
              <div className="mob-reg-section-head" style={{ paddingTop: 4 }}>
                <h3 className="mob-reg-section-title">Recipients ({recipients.length})</h3>
              </div>
              <div className="mob-reg-list">
                {isLoadingRecipients ? (
                  <div className="mob-empty">Loading recipients...</div>
                ) : recipients.length === 0 ? (
                  <div className="mob-empty">No recipients found.</div>
                ) : (
                  recipients.slice(0, 30).map((r, idx) => (
                    <div key={r.user_id || idx} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{r.name || r.email}</span>
                      <span style={{ fontSize: 13, color: r.done ? 'var(--ok-fg)' : r.seen ? 'var(--accent)' : 'var(--text-muted)' }}>
                        {r.done ? 'Done' : r.seen ? 'Seen' : 'Unseen'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', gap: 24, position: 'relative' }}>
      {/* Main Content Area */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <PageHeader
          title="Notice Broadcast & Management"
          description="Publish institutional announcements, Google Forms, and deadlines with delivery and read receipt tracking."
          actions={(
            <Link to="/notices/new" style={{ textDecoration: 'none' }}>
              <Button variant="primary" icon={<Send size={15} />}>Compose Notice</Button>
            </Link>
          )}
        />

        {/* Nudge Alert Message */}
        {nudgeMessage && (
          <div style={{
            background: 'var(--ok-bg)', border: '1px solid var(--border)', color: 'var(--on-dark)',
            padding: '10px 16px', borderRadius: 'var(--radius-input)', marginBottom: 18, fontSize: 13, fontWeight: 600,
            display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <CheckCircle2 size={16} /> {nudgeMessage}
          </div>
        )}

        <SummaryStrip
          items={[
            { label: 'Total Notices', value: totalSent },
            { label: 'Total Delivered', value: totalRecipients },
            { label: 'Overall Seen Rate', value: `${overallSeenPct}%`, hint: `${totalSeen}/${totalRecipients}` },
            { label: 'Done / Acknowledged', value: `${overallDonePct}%`, hint: `${totalDone} confirmed` },
          ]}
        />

        {/* Tabs Bar */}
        <div style={{ display: 'flex', gap: 12, borderBottom: '1px solid var(--border)', marginBottom: 20 }}>
          <button
            onClick={() => setActiveTab('sent')}
            style={{
              padding: '10px 18px', background: 'none', border: 'none', cursor: 'pointer',
              fontWeight: 600, fontSize: 14,
              color: activeTab === 'sent' ? 'var(--ink-900)' : 'var(--text-muted)',
              borderBottom: activeTab === 'sent' ? '2px solid var(--accent)' : '2px solid transparent',
              marginBottom: -1,
            }}
          >
            Sent Notices ({notices.length})
          </button>
          <button
            onClick={() => setActiveTab('drafts')}
            style={{
              padding: '10px 18px', background: 'none', border: 'none', cursor: 'pointer',
              fontWeight: 600, fontSize: 14,
              color: activeTab === 'drafts' ? 'var(--ink-900)' : 'var(--text-muted)',
              borderBottom: activeTab === 'drafts' ? '2px solid var(--accent)' : '2px solid transparent',
              marginBottom: -1,
            }}
          >
            Drafts (0)
          </button>
        </div>

        {/* Notices Content */}
        {activeTab === 'drafts' ? (
          <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-card)', padding: 48, textAlign: 'center', color: 'var(--text-muted)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
            <p>No saved drafts. All published notices appear in the &quot;Sent Notices&quot; tab.</p>
          </div>
        ) : notices.length === 0 ? (
          <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-card)', padding: 48, textAlign: 'center', color: 'var(--text-muted)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
            <div style={{ color: 'var(--accent)', marginBottom: 12, display: 'flex', justifyContent: 'center' }}><Bell size={36} /></div>
            <p style={{ fontWeight: 600, color: 'var(--ink-900)', fontFamily: 'var(--font-serif)', fontSize: 18 }}>No notices published yet.</p>
            <p style={{ fontSize: 14 }}>Click &quot;Compose Notice&quot; above to broadcast your first announcement or form.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            {notices.map((n) => {
              const catKey = (n.category || 'general').toLowerCase();
              const catStyle = CATEGORY_COLORS[catKey] || CATEGORY_COLORS.general;
              const seenPct = n.total_recipients > 0 ? Math.round((n.seen_count / n.total_recipients) * 100) : 0;
              const isSelected = n.id === selectedNoticeId;

              if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
          <div>
            <h1 className="mob-reg-title">Sent Notices</h1>
            <div className="mob-reg-sub">{totalSent} sent · {overallSeenPct}% seen · {overallDonePct}% done</div>
          </div>
          <Link to="/faculty/notices/compose" className="mob-btn-primary" style={{ minHeight: 40, padding: '0 12px', flexShrink: 0 }}>
            + Compose
          </Link>
        </div>

        {nudgeMessage && (
          <div className="mob-action-card" style={{ borderColor: 'var(--ok-fg)', color: 'var(--ok-fg)', fontSize: 14, fontWeight: 600 }}>
            {nudgeMessage}
          </div>
        )}

        <div className="mob-reg-list" style={{ marginTop: 8 }}>
          {notices.length === 0 ? (
            <div className="mob-empty">No notices sent yet.</div>
          ) : (
            notices.map((n) => (
              <div
                key={n.id}
                role="button"
                tabIndex={0}
                className="mob-reg-row"
                onClick={() => setSelectedNoticeId(n.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedNoticeId(n.id); } }}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{n.title}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: n.urgent ? 'var(--crit-fg)' : 'var(--accent)', flexShrink: 0 }}>
                    {n.urgent ? 'Urgent' : (n.category || 'General')}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                  {n.seen_count ?? 0}/{n.total_recipients ?? 0} seen · {n.done_count ?? 0} done · {formatShortDate(n.created_at)}
                </div>
              </div>
            ))
          )}
        </div>

        {selectedNotice && (
          <div className="mob-sheet-backdrop" onClick={() => setSelectedNoticeId(null)}>
            <div className="mob-sheet" role="dialog" aria-label={selectedNotice.title} onClick={(e) => e.stopPropagation()}>
              <div className="mob-sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, margin: 0 }}>{selectedNotice.title}</h2>
                <button type="button" className="mob-icon-btn" aria-label="Close" onClick={() => setSelectedNoticeId(null)}>
                  <X size={18} />
                </button>
              </div>
              <div style={{ fontSize: 14, color: 'var(--ink-900)', lineHeight: 1.5, marginBottom: 12 }}>
                {selectedNotice.body}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                <button
                  type="button"
                  className="mob-btn-primary"
                  disabled={nudgeMutation.isPending}
                  onClick={() => nudgeMutation.mutate(selectedNotice.id)}
                >
                  <Bell size={15} /> Nudge Unseen
                </button>
                <button
                  type="button"
                  className="mob-btn-secondary"
                  style={{ color: 'var(--crit-fg)', borderColor: 'var(--crit-fg)' }}
                  onClick={() => handleWithdraw(selectedNotice.id, selectedNotice.title)}
                >
                  <Trash2 size={15} /> Withdraw
                </button>
              </div>
              <div className="mob-reg-section-head" style={{ paddingTop: 4 }}>
                <h3 className="mob-reg-section-title">Recipients ({recipients.length})</h3>
              </div>
              <div className="mob-reg-list">
                {isLoadingRecipients ? (
                  <div className="mob-empty">Loading recipients...</div>
                ) : recipients.length === 0 ? (
                  <div className="mob-empty">No recipients found.</div>
                ) : (
                  recipients.slice(0, 30).map((r, idx) => (
                    <div key={r.user_id || idx} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{r.name || r.email}</span>
                      <span style={{ fontSize: 13, color: r.done ? 'var(--ok-fg)' : r.seen ? 'var(--accent)' : 'var(--text-muted)' }}>
                        {r.done ? 'Done' : r.seen ? 'Seen' : 'Unseen'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
                <div
                  key={n.id}
                  style={{
                    background: 'var(--surface)',
                    borderRadius: 'var(--radius-card)',
                    padding: 24,
                    border: isSelected ? '2px solid var(--accent)' : '1px solid var(--border)',
                    borderLeft: n.urgent ? '4px solid var(--crit-fg)' : isSelected ? '2px solid var(--accent)' : '1px solid var(--border)',
                    boxShadow: 'var(--shadow-card)',
                  }}
                >
                  {/* Top line: tags & date */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {n.urgent && (
                        <span style={{
                          background: 'var(--crit-bg)', color: 'var(--crit-fg)',
                          borderRadius: 'var(--radius-pill)', padding: '2px 10px', fontSize: 11, fontWeight: 700, letterSpacing: '0.04em',
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                        }}>
                          <AlertTriangle size={12} /> URGENT
                        </span>
                      )}
                      <span style={{
                        background: catStyle.bg, color: catStyle.text, border: `1px solid ${catStyle.border}`,
                        borderRadius: 'var(--radius-pill)', padding: '2px 10px', fontSize: 11, fontWeight: 600, textTransform: 'capitalize', letterSpacing: '0.04em',
                      }}>
                        {n.category}
                      </span>
                      {n.deadlines && n.deadlines.length > 0 && (
                        <span style={{
                          background: 'var(--watch-bg)', color: 'var(--watch-fg)',
                          borderRadius: 'var(--radius-pill)', padding: '2px 10px', fontSize: 11, fontWeight: 600,
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                        }}>
                          <Clock size={12} /> {n.deadlines.length} Deadline{n.deadlines.length > 1 ? 's' : ''} Synced
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {n.created_at ? new Date(n.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                    </span>
                  </div>

                  {/* Title & Body Preview */}
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 600, color: 'var(--ink-900)', margin: '0 0 8px 0' }}>
                    {n.title}
                  </h3>
                  <p style={{
                    fontSize: 14, color: 'var(--text)', margin: '0 0 10px 0', lineHeight: 1.5,
                    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                  }}>
                    {n.body}
                  </p>

                  {n.audience_summary && (
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 10 }}>
                      Sent to: <strong style={{ color: 'var(--ink-900)' }}>{n.audience_summary}</strong>
                    </div>
                  )}

                  {n.link && (
                    <div style={{ marginBottom: 12 }}>
                      <a href={n.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: 'var(--accent)', textDecoration: 'underline' }}>
                        🔗 {n.link}
                      </a>
                    </div>
                  )}

                  {/* Delivery Stats Bar */}
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '14px 18px', background: 'var(--bg)', borderRadius: 'var(--radius-card)', border: '1px solid var(--border)',
                    marginBottom: 18,
                  }}>
                    <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Delivered</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>{n.total_recipients}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Read Receipts</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>
                          {n.seen_count} <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted)' }}>({seenPct}%)</span>
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Completed</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>{n.done_count}</div>
                      </div>
                    </div>

                    {/* Progress bar visual */}
                    <div style={{ width: 160 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                        <span>Seen Progress</span>
                        <span style={{ fontVariantNumeric: 'tabular-nums' }}>{seenPct}%</span>
                      </div>
                      <div style={{ height: 6, background: 'var(--surface)', borderRadius: 3, overflow: 'hidden', border: '1px solid var(--border)' }}>
                        <div style={{ height: '100%', width: `${seenPct}%`, background: 'var(--accent)', borderRadius: 3 }} />
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', gap: 10 }}>
                      <button
                        onClick={() => setSelectedNoticeId(isSelected ? null : n.id)}
                        style={{
                          padding: '8px 16px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600,
                          background: isSelected ? 'var(--ink-900)' : 'var(--surface)',
                          color: isSelected ? 'var(--on-dark)' : 'var(--ink-900)',
                          border: '1px solid var(--border)', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', gap: 6,
                        }}
                      >
                        {isSelected ? <X size={14} /> : <Eye size={14} />}
                        {isSelected ? 'Close Receipts' : 'View Receipts & Roster'}
                      </button>
                      <button
                        onClick={() => setUnreadNoticeId(n.id)}
                        style={{
                          padding: '8px 16px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600,
                          background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)',
                          cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                        }}
                      >
                        <UserX size={14} /> View Unread ({n.total_recipients - (n.read_count || n.seen_count)})
                      </button>
                      <button
                        onClick={() => {
                          setCorrectionNotice(n);
                          setCorrectionTitle([Correction] );
                          setCorrectionBody('');
                        }}
                        style={{
                          padding: '8px 16px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600,
                          background: 'var(--surface)', color: 'var(--accent)', border: '1px solid var(--border)',
                          cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                        }}
                      >
                        <Edit3 size={14} /> Send Correction
                      </button>
                      <button
                        onClick={() => nudgeMutation.mutate(n.id)}
                        disabled={nudgeMutation.isPending || (n.total_recipients - n.seen_count <= 0)}
                        style={{
                          padding: '8px 16px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600,
                          background: 'var(--surface)', color: 'var(--watch-fg)', border: '1px solid var(--border)',
                          cursor: (n.total_recipients - n.seen_count <= 0) ? 'not-allowed' : 'pointer',
                          opacity: (n.total_recipients - n.seen_count <= 0) ? 0.5 : 1,
                          display: 'flex', alignItems: 'center', gap: 6,
                        }}
                      >
                        <Bell size={14} /> Nudge Unseen ({n.total_recipients - n.seen_count})
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        onClick={() => handleWithdraw(n.id, n.title)}
                        disabled={withdrawMutation.isPending}
                        style={{
                          padding: '8px 16px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600,
                          background: 'var(--surface)', color: 'var(--crit-fg)', border: '1px solid var(--border)', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', gap: 6,
                        }}
                      >
                        <Trash2 size={14} /> Withdraw
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Right Side Drawer: Read Receipts & Roster */}
      {selectedNotice && (
        <div style={{
          width: 440, background: 'var(--surface)', borderRadius: 'var(--radius-card)', border: '1px solid var(--border)',
          boxShadow: 'var(--shadow-card)', padding: 24, height: 'fit-content',
          position: 'sticky', top: 20, maxHeight: 'calc(100vh - 40px)', overflowY: 'auto',
        }}>
          {/* Drawer Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
            <div>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Delivery Receipts</span>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 600, color: 'var(--ink-900)', margin: '4px 0 0 0' }}>
                {selectedNotice.title}
              </h2>
            </div>
            <button
              onClick={() => setSelectedNoticeId(null)}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Quick Metrics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 18 }}>
            <div style={{ background: 'var(--bg)', padding: '12px 10px', borderRadius: 'var(--radius-card)', textAlign: 'center', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>{selectedNotice.total_recipients}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Delivered</div>
            </div>
            <div style={{ background: 'var(--bg)', padding: '12px 10px', borderRadius: 'var(--radius-card)', textAlign: 'center', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>{selectedNotice.seen_count}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Seen</div>
            </div>
            <div style={{ background: 'var(--bg)', padding: '12px 10px', borderRadius: 'var(--radius-card)', textAlign: 'center', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>{selectedNotice.done_count}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Done</div>
            </div>
          </div>

          {/* Filter Pills */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'All' },
              { id: 'unseen', label: `Unseen (${selectedNotice.total_recipients - selectedNotice.seen_count})` },
              { id: 'seen', label: `Seen (${selectedNotice.seen_count})` },
              { id: 'done', label: `Done (${selectedNotice.done_count})` },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setReceiptFilter(tab.id)}
                style={{
                  padding: '6px 12px', borderRadius: 'var(--radius-pill)', fontSize: 12, fontWeight: 600,
                  border: receiptFilter === tab.id ? '1px solid var(--accent)' : '1px solid var(--border)',
                  background: receiptFilter === tab.id ? 'var(--accent)' : 'var(--surface)',
                  color: receiptFilter === tab.id ? 'var(--on-dark)' : 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Roster Table */}
          {isLoadingRecipients ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>Loading roster...</div>
          ) : recipients.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No recipients match this filter.
            </div>
          ) : (
            <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-card)', overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>
                    <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Student</th>
                    <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recipients.map((r) => {
                    const isSeen = !!r.seen_at;
                    const isDone = !!r.done_at;
                    if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
          <div>
            <h1 className="mob-reg-title">Sent Notices</h1>
            <div className="mob-reg-sub">{totalSent} sent · {overallSeenPct}% seen · {overallDonePct}% done</div>
          </div>
          <Link to="/faculty/notices/compose" className="mob-btn-primary" style={{ minHeight: 40, padding: '0 12px', flexShrink: 0 }}>
            + Compose
          </Link>
        </div>

        {nudgeMessage && (
          <div className="mob-action-card" style={{ borderColor: 'var(--ok-fg)', color: 'var(--ok-fg)', fontSize: 14, fontWeight: 600 }}>
            {nudgeMessage}
          </div>
        )}

        <div className="mob-reg-list" style={{ marginTop: 8 }}>
          {notices.length === 0 ? (
            <div className="mob-empty">No notices sent yet.</div>
          ) : (
            notices.map((n) => (
              <div
                key={n.id}
                role="button"
                tabIndex={0}
                className="mob-reg-row"
                onClick={() => setSelectedNoticeId(n.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedNoticeId(n.id); } }}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{n.title}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: n.urgent ? 'var(--crit-fg)' : 'var(--accent)', flexShrink: 0 }}>
                    {n.urgent ? 'Urgent' : (n.category || 'General')}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                  {n.seen_count ?? 0}/{n.total_recipients ?? 0} seen · {n.done_count ?? 0} done · {formatShortDate(n.created_at)}
                </div>
              </div>
            ))
          )}
        </div>

        {selectedNotice && (
          <div className="mob-sheet-backdrop" onClick={() => setSelectedNoticeId(null)}>
            <div className="mob-sheet" role="dialog" aria-label={selectedNotice.title} onClick={(e) => e.stopPropagation()}>
              <div className="mob-sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, margin: 0 }}>{selectedNotice.title}</h2>
                <button type="button" className="mob-icon-btn" aria-label="Close" onClick={() => setSelectedNoticeId(null)}>
                  <X size={18} />
                </button>
              </div>
              <div style={{ fontSize: 14, color: 'var(--ink-900)', lineHeight: 1.5, marginBottom: 12 }}>
                {selectedNotice.body}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                <button
                  type="button"
                  className="mob-btn-primary"
                  disabled={nudgeMutation.isPending}
                  onClick={() => nudgeMutation.mutate(selectedNotice.id)}
                >
                  <Bell size={15} /> Nudge Unseen
                </button>
                <button
                  type="button"
                  className="mob-btn-secondary"
                  style={{ color: 'var(--crit-fg)', borderColor: 'var(--crit-fg)' }}
                  onClick={() => handleWithdraw(selectedNotice.id, selectedNotice.title)}
                >
                  <Trash2 size={15} /> Withdraw
                </button>
              </div>
              <div className="mob-reg-section-head" style={{ paddingTop: 4 }}>
                <h3 className="mob-reg-section-title">Recipients ({recipients.length})</h3>
              </div>
              <div className="mob-reg-list">
                {isLoadingRecipients ? (
                  <div className="mob-empty">Loading recipients...</div>
                ) : recipients.length === 0 ? (
                  <div className="mob-empty">No recipients found.</div>
                ) : (
                  recipients.slice(0, 30).map((r, idx) => (
                    <div key={r.user_id || idx} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{r.name || r.email}</span>
                      <span style={{ fontSize: 13, color: r.done ? 'var(--ok-fg)' : r.seen ? 'var(--accent)' : 'var(--text-muted)' }}>
                        {r.done ? 'Done' : r.seen ? 'Seen' : 'Unseen'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
                      <tr key={r.user_id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '10px 14px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--ink-900)' }}>{r.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {r.roll_no ? `${r.roll_no} · ` : ''}{r.email}
                          </div>
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          {isDone ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 4,
                              color: 'var(--on-dark)', background: 'var(--ok-bg)',
                              padding: '2px 8px', borderRadius: 'var(--radius-pill)', fontWeight: 600, fontSize: 11,
                            }}>
                              <CheckCircle2 size={12} /> Done
                            </span>
                          ) : isSeen ? (
                            <div>
                              <span style={{
                                display: 'inline-flex', alignItems: 'center', gap: 4,
                                color: 'var(--ink-900)', background: 'var(--bg)',
                                padding: '2px 8px', borderRadius: 'var(--radius-pill)', fontWeight: 600, fontSize: 11,
                              }}>
                                <Eye size={12} /> Seen
                              </span>
                              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                                {new Date(r.seen_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </div>
                            </div>
                          ) : (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 4,
                              color: 'var(--watch-fg)', background: 'var(--watch-bg)',
                              padding: '2px 8px', borderRadius: 'var(--radius-pill)', fontWeight: 600, fontSize: 11,
                            }}>
                              <Clock size={12} /> Unseen
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Quick drawer action */}
          <div style={{ marginTop: 16 }}>
            <button
              onClick={() => nudgeMutation.mutate(selectedNotice.id)}
              disabled={nudgeMutation.isPending || (selectedNotice.total_recipients - selectedNotice.seen_count <= 0)}
              style={{
                width: '100%', padding: '10px 14px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600,
                background: 'var(--watch-bg)', color: 'var(--watch-fg)', border: '1px solid var(--border)', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              }}
            >
              <Bell size={14} /> Nudge Unseen Students
            </button>
          </div>
        </div>
      )}
      {/* View Unread Recipients Modal */}
      <Dialog
        open={!!unreadNoticeId}
        onClose={() => setUnreadNoticeId(null)}
        title="Unread Recipients (Within Scope)"
        footer={<Button variant="secondary" onClick={() => setUnreadNoticeId(null)}>Close</Button>}
      >
        {isLoadingUnread ? (
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Loading unread recipients...</p>
        ) : unreadData.unread_recipients?.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--ok-fg)', fontWeight: 600 }}>All targeted recipients have read this notice!</p>
        ) : (
          <div style={{ maxHeight: 320, overflowY: 'auto' }}>
            <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                  <th style={{ padding: '6px 8px' }}>Name</th>
                  <th style={{ padding: '6px 8px' }}>Roll / Role</th>
                  <th style={{ padding: '6px 8px' }}>Email</th>
                  <th style={{ padding: '6px 8px' }}>Reason</th>
                </tr>
              </thead>
              <tbody>
                {unreadData.unread_recipients?.map((u) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '6px 8px', fontWeight: 600 }}>{u.name}</td>
                    <td style={{ padding: '6px 8px', color: 'var(--text-muted)' }}>{u.roll_no || u.role}</td>
                    <td style={{ padding: '6px 8px', color: 'var(--text-muted)' }}>{u.email}</td>
                    <td style={{ padding: '6px 8px', color: 'var(--accent)', fontStyle: 'italic' }}>{u.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Dialog>

      {/* Send Correction Modal */}
      <Dialog
        open={!!correctionNotice}
        onClose={() => setCorrectionNotice(null)}
        title="Send Correction Notice"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCorrectionNotice(null)}>Cancel</Button>
            <Button
              variant="primary"
              loading={correctionMutation.isPending}
              onClick={() => {
                if (correctionNotice && correctionTitle.trim() && correctionBody.trim()) {
                  correctionMutation.mutate({
                    id: correctionNotice.id,
                    payload: {
                      title: correctionTitle.trim(),
                      body: correctionBody.trim(),
                      priority: 'important',
                    },
                  });
                }
              }}
            >
              Send Correction
            </Button>
          </>
        }
      >
        {correctionNotice && (
          <div>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>
              This will notify the exact same recipient snapshot ({correctionNotice.total_recipients} recipients) who received Notice #{correctionNotice.id}.
            </p>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>
                Correction Title
              </label>
              <input
                type="text"
                value={correctionTitle}
                onChange={e => setCorrectionTitle(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', fontSize: 13, borderRadius: 'var(--radius-input)', border: '1px solid var(--border)' }}
              />
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>
                Correction Details / Body
              </label>
              <textarea
                rows={4}
                value={correctionBody}
                onChange={e => setCorrectionBody(e.target.value)}
                placeholder="Explain what was corrected or updated..."
                style={{ width: '100%', padding: '8px 12px', fontSize: 13, borderRadius: 'var(--radius-input)', border: '1px solid var(--border)' }}
              />
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
