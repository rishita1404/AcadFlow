import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { notificationApi } from '../../api/endpoints.js';
import { useAuth } from '../../app/AuthContext.jsx';
import useIsMobile from '../../hooks/useIsMobile.js';
import { getLocalDateStr, formatShortDate, formatSubmittedAt } from '../../utils/format.js';
import { Skeleton, EmptyState } from '../../components/ui/Skeleton.jsx';
import { Check, AlertCircle, Bell, Calendar, FileWarning, Clock, X } from 'lucide-react';

function stripEmojis(text = '') {
  return String(text).replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D\s]+/gu, '').trim();
}

function getNotificationIcon(type = '') {
  const t = String(type).toLowerCase();
  if (t.includes('missed') || t.includes('risk') || t.includes('buffer')) return AlertCircle;
  if (t.includes('assignment') || t.includes('deadline')) return FileWarning;
  if (t.includes('timetable')) return Calendar;
  if (t.includes('reminder')) return Clock;
  return Bell;
}

function groupMobileNotifications(items) {
  const out = [];
  const missedGroups = new Map();
  for (const n of items) {
    const isMissed = (n.type || '').includes('missed') || /missed submission/i.test(n.title || '');
    if (isMissed) {
      const courseMatch = String(n.message || '').match(/\bin\s+([A-Z]{2,}\d{2,}[A-Z0-9]*)/i);
      const courseCode = n.course_code || (courseMatch ? courseMatch[1] : 'Course');
      if (!missedGroups.has(courseCode)) {
        const groupObj = {
          ...n,
          _groupKey: `missed-${courseCode}`,
          _count: 1,
          _courseCode: courseCode,
        };
        missedGroups.set(courseCode, groupObj);
        out.push(groupObj);
      } else {
        const grp = missedGroups.get(courseCode);
        grp._count += 1;
        if (!n.is_read) grp.is_read = false;
      }
    } else {
      out.push(n);
    }
  }
  return out.map((item) => {
    if (item._count && item._count > 1) {
      return {
        ...item,
        title: `${item._count} missed submissions in ${item._courseCode}`,
        message: 'Tap to review missed and pending tasks.',
      };
    }
    return {
      ...item,
      title: stripEmojis(item.title),
    };
  });
}

export default function StudentNotifications() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { activeRole } = useAuth();
  const [filterType, setFilterType] = useState('all');
  const [selectedNotification, setSelectedNotification] = useState(null);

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
    : notifications.filter(n => (n.kind || n.type) === filterType);

  // Group into Today and Earlier
  const todayStr = getLocalDateStr();
  const todayList = filtered.filter(n => (n.created_at || '').slice(0, 10) === todayStr);
  const earlierList = filtered.filter(n => (n.created_at || '').slice(0, 10) !== todayStr);

  const resolveNotificationRoute = (notification) => {
    const isStudent = activeRole === 'student';
    const text = `${notification.title || ''} ${notification.message || ''}`.toLowerCase();
    const kind = (notification.kind || notification.type || '').toLowerCase();

    if (notification.assignment_id) {
      if (isStudent) return `/student/assignments/${notification.assignment_id}`;
      if (notification.course_id) return `/faculty/courses/${notification.course_id}/assignments`;
    }
    if (text.includes('missed') || text.includes('overdue') || text.includes('deadline') || text.includes('assignment') || text.includes('grade')) {
      if (isStudent) return '/student/tasks';
      if (notification.course_id) return `/faculty/courses/${notification.course_id}/assignments`;
    }
    if (text.includes('circular')) {
      return '/circulars';
    }
    const rawTitle = (notification.title || '').trim();
    const isNoticeNotif =
      text.includes('notice') ||
      (notification.message || '').toLowerCase().includes('sent to:') ||
      rawTitle.startsWith('📢') ||
      rawTitle.startsWith('🚨') ||
      rawTitle.startsWith('⭐');
    if (isNoticeNotif) {
      if (!isStudent) return '/notices';
      const cleanTitle = rawTitle.replace(/^(🚨\s*\[Urgent\]\s*|⭐\s*\[Important\]\s*|📢\s*)/i, '').trim();
      return cleanTitle ? `/student/notices?title=${encodeURIComponent(cleanTitle)}` : '/student/notices';
    }
    if (text.includes('leave') || text.includes('condonation')) {
      if (isStudent) return '/student/leave';
      if (activeRole === 'coordinator') return '/dean/condonation';
      return '/faculty/leave';
    }
    if (text.includes('timetable')) {
      if (isStudent) return '/student/timetable';
      if (activeRole === 'coordinator') return '/coordinator/timetable';
      return '/faculty/timetable';
    }
    if (
      text.includes('attendance') ||
      text.includes('buffer') ||
      text.includes('risk') ||
      kind === 'warning' ||
      kind === 'critical' ||
      kind === 'alert'
    ) {
      if (isStudent) {
        return notification.course_id ? `/student/courses/${notification.course_id}` : '/student/attendance';
      }
      if (notification.course_id) return `/faculty/courses/${notification.course_id}/at-risk`;
    }
    return null;
  };

  const handleDeepLink = (notification) => {
    if (!notification.is_read) {
      markReadMutation.mutate(notification.id);
    }
    const target = resolveNotificationRoute(notification);
    if (target) {
      navigate(target);
    } else {
      setSelectedNotification(notification);
    }
  };

  if (isMobile) {
    const unreadCount = notifications.filter(n => !n.is_read).length;
    const mobToday = groupMobileNotifications(todayList);
    const mobEarlier = groupMobileNotifications(earlierList);
    const renderMobRow = (n) => {
      const isUnread = !n.is_read;
      const isUrgent = n.priority === 'urgent' || n.priority === 'high';
      const TypeIcon = getNotificationIcon(n.type);
      return (
        <div
          key={n._groupKey || n.id}
          role="button"
          tabIndex={0}
          className={`mob-reg-row ${isUnread ? 'is-highlight' : ''}`}
          onClick={() => handleDeepLink(n)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDeepLink(n); } }}
          style={{ cursor: 'pointer', display: 'flex', alignItems: 'flex-start', gap: 10 }}
        >
          <TypeIcon size={18} style={{ color: isUrgent ? 'var(--crit-fg)' : 'var(--accent)', marginTop: 2, flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: 15, fontWeight: isUnread ? 700 : 600, color: 'var(--ink-900)' }}>
                {n.title}
              </span>
              {isUrgent && (
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--crit-fg)', flexShrink: 0 }}>
                  Urgent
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
            {mobToday.length > 0 && (
              <>
                <div className="mob-reg-section-head">
                  <h2 className="mob-reg-section-title">Today</h2>
                </div>
                <div className="mob-reg-list">{mobToday.map(renderMobRow)}</div>
              </>
            )}
            {mobEarlier.length > 0 && (
              <>
                <div className="mob-reg-section-head">
                  <h2 className="mob-reg-section-title">Earlier</h2>
                </div>
                <div className="mob-reg-list">{mobEarlier.map(renderMobRow)}</div>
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

      {/* Notification Detail Modal (when no specific deep-link target exists) */}
      {selectedNotification && (
        <div
          onClick={() => setSelectedNotification(null)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(13,27,42,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200,
          }}
        >
          <div
            role="dialog"
            aria-label={selectedNotification.title}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--surface)', borderRadius: 'var(--radius-dialog)', padding: 24,
              width: 460, maxWidth: '92%', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 10 }}>
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 700, color: 'var(--ink-900)', margin: 0 }}>
                {selectedNotification.title}
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSelectedNotification(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.5, margin: '0 0 12px', whiteSpace: 'pre-wrap' }}>
              {selectedNotification.message}
            </p>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {formatSubmittedAt(selectedNotification.created_at)}
            </div>
          </div>
        </div>
      )}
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
