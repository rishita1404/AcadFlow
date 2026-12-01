import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext.jsx';
import { useQuery } from '@tanstack/react-query';
import { notificationApi } from '../api/endpoints.js';
import PageBackButton, { getHomeRoute } from '../components/PageBackButton.jsx';
import {
  Home, CalendarDays, ClipboardList, LayoutGrid, AlertTriangle,
  Megaphone, Bell, Settings, Users, BarChart2, BookOpen,
  HeartHandshake, ChevronsLeft, ChevronsRight, Menu, X, LogOut, TrendingUp,
} from 'lucide-react';

const SIDEBAR_STORAGE_KEY = 'acadflow_sidebar_collapsed';

const STUDENT_NAV = [
  { to: '/student/home', icon: Home, label: 'Home', exact: true },
  { to: '/student/attendance', icon: BookOpen, label: 'Attendance' },
  { to: '/student/calendar', icon: CalendarDays, label: 'Calendar' },
  { to: '/student/leave', icon: CalendarDays, label: 'My Leave' },
  { to: '/student/tasks', icon: ClipboardList, label: 'Tasks' },
  { to: '/student/timetable', icon: LayoutGrid, label: 'Timetable' },
  { to: '/student/risk', icon: AlertTriangle, label: 'Risk Analysis' },
  { to: '/student/notices', icon: Megaphone, label: 'Notices' },
  { to: '/student/notifications', icon: Bell, label: 'Notifications', badge: true },
  { to: '/student/preferences', icon: Settings, label: 'Preferences' },
];

const FACULTY_NAV = [
  { to: '/faculty/home', icon: Home, label: 'Home', exact: true },
  { to: '/faculty/students', icon: Users, label: 'Assigned Students' },
  { to: '/faculty/mentees', icon: HeartHandshake, label: 'Mentees', dutyGate: 'mentor' },
  { to: '/faculty/leave-inbox', icon: ClipboardList, label: 'Leave Inbox' },
  { to: '/faculty/sections', icon: Users, label: 'Sections', dutyGate: 'course_coordinator' },
  { to: '/faculty/timetable', icon: LayoutGrid, label: 'My Timetable' },
  { to: '/notices', icon: Megaphone, label: 'Notices' },
  { to: '/notifications', icon: Bell, label: 'Notifications', badge: true },
];

const COORDINATOR_NAV = [
  { to: '/coordinator/summary', icon: BarChart2, label: 'Summary', exact: true },
  { to: '/dean/trends', icon: TrendingUp, label: 'Trends & Hotspots' },
  { to: '/coordinator/deadlines', icon: CalendarDays, label: 'Deadline Load' },
  { to: '/coordinator/students', icon: Users, label: 'Students' },
  { to: '/coordinator/teachers', icon: HeartHandshake, label: 'Teachers' },
  { to: '/coordinator/timetable', icon: LayoutGrid, label: 'Timetable' },
  { to: '/coordinator/condonation', icon: HeartHandshake, label: 'Condonations' },
  { to: '/notices', icon: Megaphone, label: 'Notices' },
  { to: '/notifications', icon: Bell, label: 'Notifications', badge: true },
];

const ADMIN_NAV = [
  { to: '/admin', icon: Home, label: 'Home', exact: true },
  { to: '/admin/risk-config', icon: Settings, label: 'Risk Config' },
  { to: '/admin/assignments', icon: ClipboardList, label: 'Assignments' },
  { to: '/admin/data', icon: Users, label: 'Data & Users' },
  { to: '/admin/timetable', icon: LayoutGrid, label: 'Timetable' },
  { to: '/notices', icon: Megaphone, label: 'Notices' },
  { to: '/admin/ml', icon: BarChart2, label: 'ML & Monitoring' },
  { to: '/admin/audit', icon: ClipboardList, label: 'Audit Log' },
  { to: '/notifications', icon: Bell, label: 'Notifications', badge: true },
];

function getNavItems(role, duties = []) {
  switch (role) {
    case 'student': return STUDENT_NAV;
    case 'faculty':
    case 'trainer':
    case 'mentor':
      return FACULTY_NAV.filter(item =>
        !item.dutyGate || duties.includes(item.dutyGate) || duties.includes('mentor') || duties.includes('course_coordinator')
      );
    case 'coordinator': return COORDINATOR_NAV;
    case 'admin': return ADMIN_NAV;
    default: return STUDENT_NAV;
  }
}

const ROLE_LABEL = {
  student: 'Student',
  faculty: 'Faculty',
  trainer: 'Faculty',
  mentor: 'Faculty Mentor',
  coordinator: 'Coordinator',
  admin: 'Admin',
};

function getInitials(name) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AppShell() {
  const { user, permissions, activeRole, switchRole, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const menuBtnRef = useRef(null);

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [collapsed]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    const handleChange = (e) => {
      setIsMobile(e.matches);
      if (!e.matches) setMobileOpen(false);
    };
    setIsMobile(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Close mobile drawer on Escape key
  useEffect(() => {
    if (!isMobile || !mobileOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobile, mobileOpen]);

  const duties = permissions?.duties || [activeRole];
  const allowedRoles = permissions?.allowed_roles || [activeRole];
  const hasMultiRoles = allowedRoles.length > 1;
  const navItems = getNavItems(activeRole || user?.role || 'student', duties);

  const { data: unread = 0 } = useQuery({
    queryKey: ['unread-count'],
    queryFn: () => notificationApi.unreadCount().then(r => r.data.unread_count).catch(() => 0),
    refetchInterval: 30_000,
  });

  const homeRoute = getHomeRoute(activeRole);
  const handleLogout = () => { logout(); navigate('/login'); };

  const isCollapsed = isMobile ? false : collapsed;
  const sidebarW = isCollapsed ? 'var(--sidebar-collapsed-w)' : 'var(--sidebar-w)';

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg)' }}>

      {/* Mobile drawer backdrop */}
      {isMobile && mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(13, 27, 42, 0.45)',
            zIndex: 40,
          }}
        />
      )}

      {/* ── Sidebar ── */}
      <aside
        id="app-sidebar"
        aria-label="Primary navigation"
        aria-hidden={isMobile && !mobileOpen ? true : undefined}
        style={{
          width: isMobile ? 'var(--sidebar-w)' : sidebarW,
          maxWidth: isMobile ? '82vw' : undefined,
          flexShrink: 0,
          height: '100vh',
          background: 'var(--ink-900)',
          color: 'var(--on-dark)',
          display: 'flex',
          flexDirection: 'column',
          transition: isMobile ? 'transform 0.2s ease' : 'width 0.2s ease',
          position: isMobile ? 'fixed' : 'sticky',
          top: 0,
          left: 0,
          bottom: isMobile ? 0 : undefined,
          transform: isMobile ? (mobileOpen ? 'translateX(0)' : 'translateX(-100%)') : undefined,
          zIndex: isMobile ? 50 : 20,
          overflow: 'hidden',
          boxShadow: isMobile && mobileOpen ? 'var(--shadow-card)' : 'none',
          pointerEvents: isMobile && !mobileOpen ? 'none' : 'auto',
        }}
      >

        {/* Wordmark / Brand Logo + In-sidebar toggle */}
        <div style={{
          height: 'var(--topbar-h)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: isCollapsed ? 4 : 8,
          padding: isCollapsed ? '0 6px' : '0 var(--space-3)',
          borderBottom: '1px solid rgba(212,196,168,0.12)',
          overflow: 'hidden',
          flexShrink: 0,
        }}>
          <Link
            to={homeRoute}
            title={isCollapsed ? 'AcadFlow Home' : undefined}
            aria-label={isCollapsed ? 'AcadFlow Home' : undefined}
            onClick={() => { if (isMobile) setMobileOpen(false); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: isCollapsed ? 0 : '6px 10px',
              width: isCollapsed ? 24 : 'auto',
              height: 36,
              flex: isCollapsed ? '0 0 24px' : '1 1 auto',
              minWidth: 0,
              borderRadius: 'var(--radius-pill)',
              textDecoration: 'none',
              justifyContent: isCollapsed ? 'center' : 'flex-start',
              transition: 'background 0.15s ease',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            <div style={{
              width: 20,
              height: 20,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              <BookOpen size={20} strokeWidth={2.2} style={{ color: 'var(--sand)' }} aria-hidden="true" />
            </div>
            {!isCollapsed && (
              <span style={{
                fontFamily: 'var(--font-serif)',
                fontWeight: 700,
                fontSize: 20,
                color: 'var(--sand)',
                whiteSpace: 'nowrap',
                letterSpacing: '-0.02em',
                lineHeight: 1,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}>
                AcadFlow
              </span>
            )}
          </Link>

          {isMobile ? (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                menuBtnRef.current?.focus();
              }}
              aria-label="Close navigation menu"
              title="Close menu"
              style={{
                width: 36,
                height: 36,
                minWidth: 36,
                minHeight: 36,
                borderRadius: 8,
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(212,196,168,0.22)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--sand)',
                flexShrink: 0,
                transition: 'background 0.15s ease, border-color 0.15s ease',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.16)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.08)';
              }}
            >
              <X size={18} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed(c => !c)}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!isCollapsed}
              aria-controls="app-sidebar"
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              style={{
                width: 36,
                height: 36,
                minWidth: 36,
                minHeight: 36,
                borderRadius: 8,
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(212,196,168,0.22)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--sand)',
                flexShrink: 0,
                transition: 'background 0.15s ease, border-color 0.15s ease',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.16)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.08)';
              }}
            >
              {isCollapsed ? <ChevronsRight size={18} aria-hidden="true" /> : <ChevronsLeft size={18} aria-hidden="true" />}
            </button>
          )}
        </div>

        {/* Nav items */}
        <nav style={{ flex: 1, overflowY: 'auto', padding: 'var(--space-4) 0' }}>
          {navItems.map(({ to, icon: Icon, label, exact, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={exact}
              title={isCollapsed ? label : undefined}
              aria-label={isCollapsed ? label : undefined}
              onClick={() => { if (isMobile) setMobileOpen(false); }}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: isCollapsed ? '10px 0' : '10px 16px',
                margin: isCollapsed ? '2px var(--space-2)' : '2px var(--space-3)',
                borderRadius: 'var(--radius-pill)',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: isActive ? 700 : 400,
                fontFamily: 'var(--font-sans)',
                color: isActive ? 'var(--on-dark)' : 'rgba(244,241,222,0.72)',
                background: isActive ? 'var(--accent)' : 'transparent',
                position: 'relative',
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                justifyContent: isCollapsed ? 'center' : 'flex-start',
                transition: 'background 0.15s, color 0.15s',
              })}
              onMouseEnter={e => {
                if (!e.currentTarget.className.includes('active'))
                  e.currentTarget.style.background = 'rgba(255,255,255,0.07)';
              }}
              onMouseLeave={e => {
                if (!e.currentTarget.className.includes('active')) {
                  e.currentTarget.style.background = 'transparent';
                }
              }}
            >
              {({ isActive }) => (
                <>
                  <div style={{
                    width: 20,
                    height: 20,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <Icon size={19} strokeWidth={isActive ? 2.4 : 1.8} aria-hidden="true" />
                  </div>
                  {!isCollapsed && (
                    <span style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
                      {badge && unread > 0 && (
                        <span style={{
                          background: 'var(--crit-bg)', color: 'var(--crit-fg)',
                          fontSize: 10, fontWeight: 700, lineHeight: 1,
                          padding: '2px 6px', borderRadius: 'var(--radius-pill)',
                          flexShrink: 0,
                        }}>
                          {unread}
                        </span>
                      )}
                    </span>
                  )}
                  {isCollapsed && badge && unread > 0 && (
                    <span
                      aria-label={`${unread} unread notifications`}
                      style={{
                        position: 'absolute',
                        top: 6,
                        right: 10,
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: 'var(--crit-fg)',
                        border: '1.5px solid var(--ink-900)',
                      }}
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Role switcher */}
        {hasMultiRoles && !isCollapsed && (
          <div style={{
            margin: 'var(--space-3)',
            padding: 'var(--space-3) var(--space-4)',
            background: 'rgba(255,255,255,0.05)',
            borderRadius: 12,
            borderTop: '1px solid rgba(212,196,168,0.1)',
          }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(244,241,222,0.4)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
              Active role
            </div>
            <select
              value={activeRole}
              onChange={(e) => {
                if (typeof switchRole === 'function') switchRole(e.target.value);
                const role = e.target.value;
                navigate(getHomeRoute(role));
              }}
              style={{
                width: '100%',
                padding: '5px 8px',
                borderRadius: 8,
                border: '1px solid rgba(212,196,168,0.2)',
                background: 'rgba(255,255,255,0.08)',
                color: 'var(--on-dark)',
                fontSize: 13,
                fontFamily: 'var(--font-sans)',
                fontWeight: 600,
              }}
            >
              {allowedRoles.map(r => (
                <option key={r} value={r} style={{ background: 'var(--ink-800)' }}>{ROLE_LABEL[r] || r}</option>
              ))}
            </select>
          </div>
        )}

        {/* User card + logout */}
        <div style={{
          borderTop: '1px solid rgba(212,196,168,0.12)',
          padding: isCollapsed ? 'var(--space-3) var(--space-2)' : 'var(--space-4)',
          display: 'flex',
          flexDirection: isCollapsed ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: isCollapsed ? 'center' : 'space-between',
          gap: isCollapsed ? 8 : 10,
        }}>
          {user && (
            <div
              title={isCollapsed ? `${user.name} (${ROLE_LABEL[activeRole] || activeRole})` : undefined}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flex: isCollapsed ? '0 0 auto' : 1,
                minWidth: 0,
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: 'var(--accent)',
                  color: 'var(--on-dark)',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {getInitials(user.name)}
              </div>
              {!isCollapsed && (
                <div style={{ flex: 1, overflow: 'hidden', minWidth: 0 }}>
                  <div style={{
                    fontSize: 13, fontWeight: 700,
                    color: 'var(--on-dark)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                  }}>{user.name}</div>
                  <div style={{ fontSize: 11, color: 'rgba(244,241,222,0.55)', textTransform: 'capitalize' }}>
                    {ROLE_LABEL[activeRole] || activeRole}
                  </div>
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            style={{
              width: 36,
              height: 36,
              minWidth: 36,
              minHeight: 36,
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(212,196,168,0.15)',
              borderRadius: 8,
              cursor: 'pointer',
              color: 'rgba(244,241,222,0.72)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              transition: 'background 0.15s ease',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.14)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
            }}
          >
            <LogOut size={16} aria-hidden="true" />
          </button>
        </div>
      </aside>

      {/* ── Main area ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, height: '100vh', overflow: 'hidden' }}>

        {/* Top bar */}
        <header style={{
          height: 'var(--topbar-h)',
          background: 'var(--bg)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          padding: isMobile ? '0 var(--space-4)' : '0 var(--space-8)',
          gap: 'var(--space-4)',
          flexShrink: 0,
        }}>
          {isMobile && (
            <button
              ref={menuBtnRef}
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              aria-controls="app-sidebar"
              style={{
                width: 38,
                height: 38,
                minWidth: 38,
                minHeight: 38,
                borderRadius: 8,
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--ink-900)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
          )}

          {/* spacer */}
          <div style={{ flex: 1 }} />

          {/* Notification badge */}
          <NavLink
            to={activeRole === 'student' ? '/student/notifications' : '/notifications'}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '7px 14px',
              borderRadius: 'var(--radius-pill)',
              background: unread > 0 ? 'var(--crit-bg)' : 'var(--surface)',
              border: `1px solid ${unread > 0 ? 'var(--crit-fg)' : 'var(--border)'}`,
              color: unread > 0 ? 'var(--crit-fg)' : 'var(--text-muted)',
              fontSize: 13, fontWeight: 600, textDecoration: 'none',
            }}
          >
            <Bell size={15} aria-hidden="true" />
            {unread > 0 ? `${unread} alert${unread > 1 ? 's' : ''}` : 'Alerts'}
          </NavLink>
        </header>

        <main style={{ flex: 1, overflowY: 'auto', padding: isMobile ? 'var(--space-4)' : 'var(--space-6) var(--space-8)' }}>
          <PageBackButton />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
