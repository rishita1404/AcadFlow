import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, matchPath } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../app/AuthContext.jsx';
import useIsMobile from '../hooks/useIsMobile.js';

export function getHomeRoute(role) {
  if (role === 'admin') return '/admin';
  if (role === 'coordinator') return '/coordinator/summary';
  if (role === 'faculty' || role === 'trainer' || role === 'mentor') return '/faculty/home';
  return '/student/home';
}

const HOME_ROUTES = new Set([
  '/',
  '/login',
  '/student/home',
  '/faculty/home',
  '/coordinator/summary',
  '/admin',
]);

export function isHomeRoute(pathname) {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return HOME_ROUTES.has(normalized);
}

/**
 * Ordered route-to-parent rules. More specific patterns come first.
 * Values can be a static string or a function receiving matched params.
 */
const PARENT_ROUTE_RULES = [
  // Student
  { pattern: '/student/assignments/:id', parent: () => '/student/tasks' },
  { pattern: '/student/courses/:id', parent: () => '/student/home' },
  { pattern: '/student/leave/:sub', parent: () => '/student/leave' },
  { pattern: '/student/*', parent: () => '/student/home' },

  // Faculty
  { pattern: '/faculty/courses/:id/attendance', parent: ({ id }) => `/faculty/courses/${id}` },
  { pattern: '/faculty/courses/:id/at-risk', parent: ({ id }) => `/faculty/courses/${id}` },
  { pattern: '/faculty/courses/:id/assignments', parent: ({ id }) => `/faculty/courses/${id}` },
  { pattern: '/faculty/courses/:id/sections', parent: ({ id }) => `/faculty/courses/${id}` },
  { pattern: '/faculty/courses/:id', parent: () => '/faculty/home' },
  { pattern: '/faculty/mentees/:id', parent: () => '/faculty/mentees' },
  { pattern: '/faculty/*', parent: () => '/faculty/home' },

  // Coordinator & Dean
  { pattern: '/coordinator/timetable/grid', parent: () => '/coordinator/timetable' },
  { pattern: '/coordinator/*', parent: () => '/coordinator/summary' },
  { pattern: '/dean/*', parent: () => '/coordinator/summary' },

  // Admin
  { pattern: '/admin/*', parent: () => '/admin' },

  // Shared
  { pattern: '/notices/new', parent: () => '/notices' },
];

export function resolveParentRoute(pathname, activeRole) {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  for (const rule of PARENT_ROUTE_RULES) {
    const match = matchPath({ path: rule.pattern, end: true }, normalized);
    if (match) {
      const target = rule.parent(match.params || {});
      if (target && target !== normalized && target !== '/login') {
        return target;
      }
    }
  }
  const home = getHomeRoute(activeRole);
  return home !== normalized ? home : '/';
}

/**
 * Shared back button rendered once in AppShell at the top-left of the content area.
 * Reserves a consistent 36px row height on all pages so titles do not jump.
 */
export default function PageBackButton() {
  const location = useLocation();
  const navigate = useNavigate();
  const { activeRole } = useAuth();
  const isMobile = useIsMobile();
  const historyStackRef = useRef([]);

  const currentFull = `${location.pathname}${location.search || ''}`;

  useEffect(() => {
    const stack = historyStackRef.current;
    if (location.pathname === '/login') return;
    if (stack[stack.length - 1] !== currentFull) {
      stack.push(currentFull);
      if (stack.length > 50) stack.shift();
    }
  }, [currentFull, location.pathname]);

  const hidden = isHomeRoute(location.pathname);

  const handleBack = () => {
    const stack = historyStackRef.current;
    const hasInAppPrev =
      stack.length > 1 &&
      typeof window !== 'undefined' &&
      (window.history.state?.idx ?? 0) > 0;

    if (hasInAppPrev) {
      const prevEntry = stack[stack.length - 2];
      if (prevEntry && !prevEntry.startsWith('/login') && prevEntry !== currentFull) {
        stack.pop();
        navigate(-1);
        return;
      }
    }

    const fallback = resolveParentRoute(location.pathname, activeRole);
    navigate(fallback);
  };

  if (hidden && isMobile) {
    return null;
  }

  return (
    <div
      style={{
        minHeight: 36,
        display: 'flex',
        alignItems: 'center',
        marginBottom: 'var(--space-3)',
      }}
    >
      {!hidden && (
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            height: 36,
            minHeight: 36,
            padding: '0 12px',
            borderRadius: 'var(--radius-pill)',
            border: '1px solid transparent',
            background: 'transparent',
            color: 'var(--text-muted)',
            fontSize: 13,
            fontWeight: 600,
            fontFamily: 'var(--font-sans)',
            cursor: 'pointer',
            transition: 'background 0.15s ease, color 0.15s ease, border-color 0.15s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'var(--surface)';
            e.currentTarget.style.borderColor = 'var(--border)';
            e.currentTarget.style.color = 'var(--ink-900)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.borderColor = 'transparent';
            e.currentTarget.style.color = 'var(--text-muted)';
          }}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back</span>
        </button>
      )}
    </div>
  );
}
