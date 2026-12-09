import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { notificationApi } from '../../api/endpoints.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import { getLocalDateStr, formatShortDate } from '../../utils/format.js';
import { Skeleton, EmptyState } from '../../components/ui/Skeleton.jsx';
import { Check, AlertCircle } from 'lucide-react';

export default function StudentNotifications() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [filterType, setFilterType] = useState('all');

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['student-notifications'],
    queryFn: () => notificationApi.list().then(r => r.data.items || r.data),
  });

  const markReadMutation = useMutation({
    mutationFn: (id) => notificationApi.markRead(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-notifications'] });
      qc.invalidateQueries({ queryKey: ['unread-count'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationApi.markAllRead(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student-notifications'] });
      qc.invalidateQueries({ queryKey: ['unread-count'] });
    },
  });

  if (isLoading) {
    return (
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <Skeleton height={100} style={{ marginBottom: 20 }} />
        <Skeleton height={80} style={{ marginBottom: 10 }} />
        <Skeleton height={80} style={{ marginBottom: 10 }} />
        <Skeleton height={80} />
      </div>
    );
  }

  // Filter
  const filtered = filterType === 'all'
    ? notifications
    : notifications.filter(n => n.type === filterType);

  // Group into Today and Earlier
  const todayStr = getLocalDateStr();
  const todayList = filtered.filter(n => (n.created_at || '').slice(0, 10) === todayStr);
  const earlierList = filtered.filter(n => (n.created_at || '').slice(0, 10) !== todayStr);

  const handleDeepLink = (notification) => {
    if (!notification.is_read) {
      markReadMutation.mutate(notification.id);
    }
    const t = notification.type || '';
    if (t.includes('assignment') || t.includes('deadline') || t.includes('reminder')) {
      if (notification.entity_id) navigate(`/student/assignments/${notification.entity_id}`);
      else navigate('/student/tasks');
    } else if (t.includes('announcement') || t.includes('course')) {
      if (notification.entity_id) navigate(`/student/courses/${notification.entity_id}`);
      else navigate('/student/courses');
    } else if (t.includes('status') || t.includes('buffer') || t.includes('risk')) {
      navigate('/student/risk');
    } else if (t.includes('timetable')) {
      navigate('/student/timetable');
    } else if (t.includes('notice')) {
      navigate('/student/notices');
    } else {
      navigate('/student/home');
    }
  };

  if (isMobile) {
    const unreadCount = notifications.filter(n => !n.is_read).length;
    const renderMobRow = (n) => {
      const isUnread = !n.is_read;
      const isUrgent = n.priority === 'urgent' || n.priority === 'high';
      return (
        <div
          key={n.id}
          role="button"
          tabIndex={0}
          className={`mob-reg-row ${isUnread ? 'is-highlight' : ''}`}
          onClick={() => handleDeepLink(n)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDeepLink(n); } }}
          style={{ cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: 15, fontWeight: isUnread ? 700 : 600, color: 'var(--ink-900)' }}>
              {n.title}
            </span>
            {isUrgent && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, fontWeight: 700, color: 'var(--crit-fg)', flexShrink: 0 }}>
                <AlertCircle size={13} /> Urgent
              </span>
            )}
          </div>
          {n.message && (
            <div style={{ fontSize: 14, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.45 }}>
              {n.message}
            </div>
          )}
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 6 }}>
            {formatShortDate(n.created_at) || 'Recent'}{isUnread ? ' · Unread' : ''}
          </div>
        </div>
      );
    };

    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">Notifications</h1>
          <div className="mob-reg-sub">{unreadCount} unread</div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8, margin: '12px 0 8px' }}>
          <select
            aria-label="Filter notifications"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="mob-select"
          >
            <option value="all">All alerts</option>
            <option value="buffer_warning">Buffer warnings</option>
            <option value="assignment_reminder">Assignment reminders</option>
            <option value="notice_new">Notices</option>
            <option value="timetable_updated">Timetable changes</option>
          </select>
          <button
            type="button"
            className="mob-btn-secondary"
            disabled={markAllReadMutation.isPending}
            onClick={() => markAllReadMutation.mutate()}
          >
            <Check size={15} /> Read all
          </button>
        </div>

        {filtered.length === 0 ? (
          <div className="mob-empty">You are all caught up.</div>
        ) : (
          <>
            {todayList.length > 0 && (
              <>
                <div className="mob-reg-section-head">
                  <h2 className="mob-reg-section-title">Today</h2>
                </div>
                <div className="mob-reg-list">{todayList.map(renderMobRow)}</div>
              </>
            )}
            {earlierList.length > 0 && (
              <>
                <div className="mob-reg-section-head">
                  <h2 className="mob-reg-section-title">Earlier</h2>
                </div>
                <div className="mob-reg-list">{earlierList.map(renderMobRow)}</div>
              </>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', color: 'var(--text)' }}>
      {/* Header */}
      <div style={{
        background: 'var(--surface)', borderRadius: 'var(--radius-card)', padding: '20px 24px', border: '1px solid var(--border)',
        marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12,
        boxShadow: 'var(--shadow-card)',
      }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 700, color: 'var(--ink-900)', margin: 0 }}>
            Notifications & Reminders
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>
            System alerts, deadline nudges, timetable changes, and course updates.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <select
            value={filterType}
            onChange={e => setFilterType(e.target.value)}
            style={{ padding: '6px 14px', borderRadius: 'var(--radius-pill)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13 }}
          >
            <option value="all">All Alerts</option>
            <option value="buffer_warning">Buffer Warnings</option>
            <option value="assignment_reminder">Assignment Reminders</option>
            <option value="notice_new">Notices</option>
            <option value="timetable_updated">Timetable Changes</option>
          </select>

          <button
            onClick={() => markAllReadMutation.mutate()}
            style={{
              padding: '6px 16px', background: 'var(--bg)', color: 'var(--text)',
              border: '1px solid var(--border)', borderRadius: 'var(--radius-pill)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
              transition: 'background 0.15s',
            }}
          >
            ✓ Mark All Read
          </button>
        </div>
      </div>

      {/* Notifications List */}
      <div style={{ display: 'grid', gap: 16 }}>
        {/* Today Section */}
        {todayList.length > 0 && (
          <div>
            <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Today
            </h3>
            <div style={{ display: 'grid', gap: 8 }}>
              {todayList.map(n => (
                <NotificationCard key={n.id} n={n} onClick={() => handleDeepLink(n)} />
              ))}
            </div>
          </div>
        )}

        {/* Earlier Section */}
        <div>
          {todayList.length > 0 && earlierList.length > 0 && (
            <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)', margin: '14px 0 10px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Earlier
            </h3>
          )}
          {filtered.length === 0 ? (
            <EmptyState title="No notifications to display" description="You are all caught up!" />
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {earlierList.map(n => (
                <NotificationCard key={n.id} n={n} onClick={() => handleDeepLink(n)} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function NotificationCard({ n, onClick }) {
  const isUnread = !n.is_read;
  const isUrgent = n.priority === 'urgent' || n.priority === 'high';

  return (
    <div
      onClick={onClick}
      style={{
        background: isUnread ? (isUrgent ? 'var(--crit-bg)' : 'var(--bg)') : 'var(--surface)',
        border: `1px solid ${isUnread ? (isUrgent ? 'var(--crit-fg)' : 'var(--sand)') : 'var(--border)'}`,
        borderRadius: 'var(--radius-input)',
        padding: '14px 18px',
        cursor: 'pointer',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        boxShadow: isUnread ? 'var(--shadow-card)' : 'none',
        transition: 'all 0.15s',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ fontSize: 20 }}>
          {n.type?.includes('warning') ? '⚠️' : n.type?.includes('timetable') ? '🗓' : n.type?.includes('notice') ? '📢' : '🔔'}
        </span>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <strong style={{ fontSize: 14, color: 'var(--ink-900)' }}>{n.title}</strong>
            {isUnread && (
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)' }} />
            )}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text)', marginTop: 2 }}>{n.message}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
            {n.created_at ? new Date(n.created_at).toLocaleString() : 'Recently'}
          </div>
        </div>
      </div>

      <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
        Open →
      </span>
    </div>
  );
}
