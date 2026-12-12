import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, X } from 'lucide-react';
import { notificationApi } from '../api/endpoints.js';

export default function NotificationToast({ activeRole, userId }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [toasts, setToasts] = useState([]);
  const seenIdsRef = useRef(new Set());
  const timersRef = useRef({});

  // Restore shown toast IDs for this tab session so page navigation doesn't re-pop old alerts
  useEffect(() => {
    if (!userId) return;
    try {
      const raw = sessionStorage.getItem(`acadflow_toast_seen_${userId}`);
      seenIdsRef.current = new Set(raw ? JSON.parse(raw) : []);
    } catch {
      seenIdsRef.current = new Set();
    }
    setToasts([]);
  }, [userId]);

  const { data: recent = [] } = useQuery({
    queryKey: ['notification-toast-feed', userId],
    queryFn: () => notificationApi.list({ limit: 5 }).then(r => r.data || []),
    enabled: Boolean(userId),
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
  });

  const dismissToast = (id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
  };

  useEffect(() => {
    if (!userId || !Array.isArray(recent) || recent.length === 0) return;

    const freshUnread = recent
      .filter(n => !n.is_read && !seenIdsRef.current.has(n.id))
      .slice(0, 3);

    if (freshUnread.length === 0) return;

    freshUnread.forEach(n => {
      seenIdsRef.current.add(n.id);
      timersRef.current[n.id] = setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== n.id));
        delete timersRef.current[n.id];
      }, 7000);
    });

    try {
      const arr = Array.from(seenIdsRef.current).slice(-100);
      sessionStorage.setItem(`acadflow_toast_seen_${userId}`, JSON.stringify(arr));
    } catch {
      // Ignore storage errors
    }

    setToasts(prev => {
      const existingIds = new Set(prev.map(t => t.id));
      const merged = [...freshUnread.filter(n => !existingIds.has(n.id)), ...prev];
      return merged.slice(0, 3);
    });
  }, [recent, userId]);

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach(clearTimeout);
    };
  }, []);

  if (toasts.length === 0) return null;

  const defaultRoute = activeRole === 'student' ? '/student/notifications' : '/notifications';
  const resolveToastRoute = (toast) => {
    const rawTitle = (toast.title || '').trim();
    const text = `${rawTitle} ${toast.message || ''}`.toLowerCase();
    const isNotice =
      text.includes('notice') ||
      text.includes('sent to:') ||
      rawTitle.startsWith('📢') ||
      rawTitle.startsWith('🚨') ||
      rawTitle.startsWith('⭐');
    if (isNotice) {
      if (activeRole !== 'student') return '/notices';
      const cleanTitle = rawTitle.replace(/^(🚨\s*\[Urgent\]\s*|⭐\s*\[Important\]\s*|📢\s*)/i, '').trim();
      return cleanTitle ? `/student/notices?title=${encodeURIComponent(cleanTitle)}` : '/student/notices';
    }
    return defaultRoute;
  };

  return (
    <div
      aria-live="polite"
      aria-label="New notifications"
      style={{
        position: 'fixed',
        bottom: 20,
        right: 20,
        zIndex: 1300,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        width: 340,
        maxWidth: 'calc(100vw - 32px)',
      }}
    >
      {toasts.map(toast => {
        const isCritical = toast.kind === 'critical' || toast.kind === 'alert' || toast.kind === 'warning';
        return (
          <div
            key={toast.id}
            role="status"
            onClick={async () => {
              dismissToast(toast.id);
              try {
                await notificationApi.markRead(toast.id);
                queryClient.invalidateQueries({ queryKey: ['unread-count'] });
              } catch {
                // Ignore mark-read error on navigation
              }
              navigate(resolveToastRoute(toast));
            }}
            style={{
              background: 'var(--surface)',
              color: 'var(--ink-900)',
              border: '1px solid var(--border)',
              borderLeft: `4px solid ${isCritical ? 'var(--crit-fg)' : 'var(--accent)'}`,
              borderRadius: 'var(--radius-card)',
              padding: '12px 14px',
              boxShadow: '0 10px 28px rgba(13, 27, 42, 0.16)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
            }}
          >
            <div
              aria-hidden="true"
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: isCritical ? 'var(--crit-bg)' : 'var(--bg)',
                color: isCritical ? 'var(--crit-fg)' : 'var(--accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                marginTop: 2,
              }}
            >
              <Bell size={15} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: 'var(--ink-900)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {toast.title}
                </span>
                <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  Now
                </span>
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: 'var(--text)',
                  marginTop: 3,
                  lineHeight: 1.4,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {toast.message}
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={(e) => {
                e.stopPropagation();
                dismissToast(toast.id);
              }}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: 2,
                display: 'inline-flex',
                flexShrink: 0,
              }}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
