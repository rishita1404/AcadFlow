import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext.jsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationApi, profileApi } from '../api/endpoints.js';
import PageBackButton, { getHomeRoute } from '../components/PageBackButton.jsx';
import NotificationToast from '../components/NotificationToast.jsx';
import { useCapacitorAppLifecycle, useNetworkStatus } from '../utils/nativeRuntime.js';
import {
  Home, CalendarDays, CalendarCheck2, ClipboardList, LayoutGrid, AlertTriangle,
  Megaphone, Bell, Settings, Users, BarChart2, BookOpen,
  HeartHandshake, ChevronsLeft, ChevronsRight, Menu, X, LogOut, TrendingUp,
  ShieldCheck, CheckSquare, User, ChevronDown, Check, MoreHorizontal,
} from 'lucide-react';

const SIDEBAR_STORAGE_KEY = 'acadflow_sidebar_collapsed';

const STUDENT_NAV = [
  { to: '/student/home', icon: Home, label: 'Home', exact: true, section: 'Academics' },
  { to: '/student/attendance', icon: BookOpen, label: 'Attendance', section: 'Academics' },
  { to: '/student/calendar', icon: CalendarDays, label: 'Calendar', section: 'Academics' },
  { to: '/student/timetable', icon: LayoutGrid, label: 'Timetable', section: 'Academics' },
  { to: '/student/tasks', icon: ClipboardList, label: 'Tasks', section: 'Academics' },
  { to: '/student/risk', icon: AlertTriangle, label: 'Risk Analysis', section: 'Academics' },
  { to: '/student/leave', icon: CalendarCheck2, label: 'My Leave', section: 'Updates & Leave' },
  { to: '/student/notices', icon: Megaphone, label: 'Notices', section: 'Updates & Leave' },
  { to: '/student/notifications', icon: Bell, label: 'Notifications', badge: true, section: 'Updates & Leave' },
  { to: '/student/preferences', icon: Settings, label: 'Preferences', section: 'Account' },
];

const FACULTY_NAV = [
  { to: '/faculty/home', icon: Home, label: 'Home', exact: true, section: 'Teaching' },
  { to: '/faculty/attendance', icon: CheckSquare, label: 'Mark Attendance', section: 'Teaching' },
  { to: '/faculty/students', icon: Users, label: 'Assigned Students', section: 'Teaching' },
  { to: '/faculty/mentees', icon: HeartHandshake, label: 'Mentees', dutyGate: 'mentor', section: 'Teaching' },
  { to: '/faculty/timetable', icon: LayoutGrid, label: 'My Timetable', section: 'Teaching' },
  { to: '/faculty/leave-inbox', icon: CalendarCheck2, label: 'Leave Inbox', section: 'Updates & Leave' },
  { to: '/notices', icon: Megaphone, label: 'Notices', section: 'Updates & Leave' },
  { to: '/notifications', icon: Bell, label: 'Notifications', badge: true, section: 'Updates & Leave' },
];

const COORDINATOR_NAV = [
  { to: '/coordinator/summary', icon: BarChart2, label: 'Summary', exact: true, section: 'Overview' },
  { to: '/dean/trends', icon: TrendingUp, label: 'Trends & Hotspots', section: 'Overview' },
  { to: '/coordinator/deadlines', icon: CalendarDays, label: 'Deadline Load', section: 'Overview' },
  { to: '/coordinator/students', icon: Users, label: 'Students', section: 'Operations' },
  { to: '/coordinator/teachers', icon: HeartHandshake, label: 'Teachers', section: 'Operations' },
  { to: '/coordinator/timetable', icon: LayoutGrid, label: 'Timetable', section: 'Operations' },
  { to: '/coordinator/condonation', icon: CheckSquare, label: 'Condonations', section: 'Operations' },
  { to: '/notices', icon: Megaphone, label: 'Notices', section: 'Updates' },
  { to: '/notifications', icon: Bell, label: 'Notifications', badge: true, section: 'Updates' },
];

const ADMIN_NAV = [
  { to: '/admin', icon: Home, label: 'Home', exact: true, section: 'Administration' },
  { to: '/admin/data', icon: Users, label: 'Data & Users', section: 'Administration' },
  { to: '/admin/risk-config', icon: Settings, label: 'Risk Config', section: 'Administration' },
  { to: '/admin/assignments', icon: ClipboardList, label: 'Assignments', section: 'Administration' },
  { to: '/admin/timetable', icon: LayoutGrid, label: 'Timetable', section: 'Administration' },
  { to: '/admin/ml', icon: BarChart2, label: 'ML & Monitoring', section: 'Monitoring' },
  { to: '/admin/audit', icon: ShieldCheck, label: 'Audit Log', section: 'Monitoring' },
  { to: '/notices', icon: Megaphone, label: 'Notices', section: 'Monitoring' },
  { to: '/notifications', icon: Bell, label: 'Notifications', badge: true, section: 'Monitoring' },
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

function getMobilePrimaryNav(role, duties = []) {
  const all = getNavItems(role, duties);
  const preferredPaths = {
    student: ['/student/home', '/student/attendance', '/student/tasks', '/student/leave'],
    faculty: ['/faculty/home', '/faculty/attendance', '/faculty/leave-inbox', '/notices'],
    trainer: ['/faculty/home', '/faculty/attendance', '/faculty/leave-inbox', '/notices'],
    mentor: ['/faculty/home', '/faculty/attendance', '/faculty/leave-inbox', '/notices'],
    coordinator: ['/coordinator/summary', '/dean/trends', '/coordinator/students', '/coordinator/condonation'],
    admin: ['/admin', '/admin/users', '/admin/audit', '/notices'],
  }[role] || [];
  const primary = [];
  for (const p of preferredPaths) {
    const found = all.find((item) => item.to === p);
    if (found) primary.push(found);
  }
  for (const item of all) {
    if (primary.length >= 4) break;
    if (!primary.some((p) => p.to === item.to)) primary.push(item);
  }
  return primary.slice(0, 4);
}

function groupNavItems(items) {
  const groups = [];
  for (const item of items) {
    const key = item.section || 'Navigation';
    let group = groups.find(g => g.section === key);
    if (!group) {
      group = { section: key, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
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
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef(null);
  const isOnline = useNetworkStatus();
  useCapacitorAppLifecycle(navigate, location.pathname);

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

  useEffect(() => {
    setMobileOpen(false);
    setUserMenuOpen(false);
    if (location.pathname === '/profile') {
      document.title = 'Profile · AcadFlow';
      return;
    }
    const matched = [...STUDENT_NAV, ...FACULTY_NAV, ...COORDINATOR_NAV, ...ADMIN_NAV]
      .find(item => location.pathname === item.to || (item.to !== '/' && location.pathname.startsWith(item.to + '/')));
    document.title = matched ? `${matched.label} · AcadFlow` : 'AcadFlow: Unified Academic Platform';
  }, [location.pathname]);

  useEffect(() => {
    if (!userMenuOpen) return undefined;
    const handlePointerDown = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [userMenuOpen]);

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
  const navGroups = groupNavItems(navItems);

  const qc = useQueryClient();

  const { data: unread = 0 } = useQuery({
    queryKey: ['unread-count', user?.id],
    queryFn: () => notificationApi.unreadCount().then(r => r.data.unread_count).catch(() => 0),
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
  });

  const { data: myProfile } = useQuery({
    queryKey: ['my-profile', user?.id],
    queryFn: () => profileApi.getProfile().then(r => r.data).catch(() => null),
    staleTime: 30_000,
  });
  const displayName = myProfile?.name || user?.name || user?.email || 'User';

  useEffect(() => {
    if (myProfile?.must_change_password && location.pathname !== '/profile') {
      navigate('/profile?tab=account', { replace: true });
    }
  }, [myProfile?.must_change_password, location.pathname, navigate]);

  const homeRoute = getHomeRoute(activeRole);
  const handleLogout = () => {
    qc.clear();
    logout();
    navigate('/login');
  };

  const isCollapsed = isMobile ? false : collapsed;
  const sidebarW = isCollapsed ? 'var(--sidebar-collapsed-w)' : 'var(--sidebar-w)';
  const mobilePrimaryTabs = getMobilePrimaryNav(activeRole || user?.role || 'student', duties);
  const mobileOverflowItems = navItems.filter((item) => !mobilePrimaryTabs.some((p) => p.to === item.to));
  const initials = displayName.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'U';

  if (isMobile) {
    return (
      <div className="mob-shell">
        <header className="mob-topbar">
          <Link to={homeRoute} className="mob-topbar-brand" style={{ textDecoration: 'none' }}>
            <span className="mob-topbar-logo" aria-hidden="true">
              <BookOpen size={18} strokeWidth={2.2} />
            </span>
            <div>
              <div className="mob-topbar-title">AcadFlow</div>
              <div className="mob-topbar-role">{ROLE_LABEL[activeRole] || activeRole || 'Workspace'}</div>
            </div>
          </Link>

          <div className="mob-topbar-actions">
            <NavLink
              to={activeRole === 'student' ? '/student/notifications' : '/notifications'}
              className="mob-icon-btn"
              aria-label="Notifications"
            >
              <Bell size={18} />
              {unread > 0 && <span className="mob-badge-dot">{unread > 99 ? '99+' : unread}</span>}
            </NavLink>
            <Link to="/profile" className="mob-icon-btn" aria-label="Open profile">
              {initials}
            </Link>
          </div>
        </header>

        <main className="mob-main">
          {!isOnline && (
            <div
              role="status"
              style={{
                background: 'var(--crit-bg)',
                border: '1px solid var(--crit-fg)',
                color: 'var(--crit-fg)',
                borderRadius: 8,
                padding: '8px 12px',
                marginBottom: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <span>You are offline. Reconnect to sync.</span>
              <button
                type="button"
                onClick={() => queryClient.invalidateQueries()}
                style={{
                  background: 'var(--crit-fg)',
                  color: 'var(--on-dark)',
                  border: 'none',
                  borderRadius: 999,
                  padding: '4px 10px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Retry
              </button>
            </div>
          )}
          <PageBackButton />
          <Outlet />
        </main>
        <NotificationToast activeRole={activeRole} userId={user?.id} />

        <nav className="mob-bottom-nav" aria-label="Mobile bottom navigation">
          {mobilePrimaryTabs.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) => `mob-nav-tab ${isActive ? 'is-active' : ''}`}
              >
                <Icon size={20} aria-hidden="true" />
                <span>{item.label.replace('Mark ', '').replace(' Inbox', '')}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            className={`mob-nav-tab ${mobileOpen ? 'is-active' : ''}`}
            onClick={() => setMobileOpen(true)}
            aria-label="More navigation"
          >
            <MoreHorizontal size={20} aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>

        {mobileOpen && (
          <div className="mob-sheet-backdrop" onClick={() => setMobileOpen(false)}>
            <div
              className="mob-sheet"
              role="dialog"
              aria-label="More navigation"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mob-sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: 17, fontWeight: 700, color: 'var(--ink-900)' }}>
                    {displayName}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {ROLE_LABEL[activeRole] || activeRole}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="mob-icon-btn"
                  aria-label="Close menu"
                >
                  <X size={18} />
                </button>
              </div>

              {hasMultiRoles && (
                <div style={{ marginBottom: 12, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                    Switch Role
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {allowedRoles.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          switchRole(r);
                          setMobileOpen(false);
                          navigate(getHomeRoute(r));
                        }}
                        style={{
                          minHeight: 44,
                          padding: '8px 14px',
                          borderRadius: 'var(--radius-pill)',
                          border: '1px solid var(--border)',
                          background: r === activeRole ? 'var(--ink-900)' : 'var(--bg)',
                          color: r === activeRole ? 'var(--on-dark)' : 'var(--ink-900)',
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {ROLE_LABEL[r] || r}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {mobileOverflowItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.exact}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) => `mob-sheet-item ${isActive ? 'is-active' : ''}`}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
                <Link to="/profile" onClick={() => setMobileOpen(false)} className="mob-sheet-item">
                  <User size={18} aria-hidden="true" />
                  <span>Profile &amp; Account</span>
                </Link>
                <button
                  type="button"
                  onClick={() => { setMobileOpen(false); handleLogout(); }}
                  className="mob-sheet-item"
                  style={{ color: 'var(--crit-fg)' }}
                >
                  <LogOut size={18} aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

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
          borderRight: '1px solid rgba(212, 196, 168, 0.12)',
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
          padding: isCollapsed ? '0 6px' : '0 14px',
          borderBottom: '1px solid rgba(212,196,168,0.1)',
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
              padding: isCollapsed ? 0 : '4px 6px',
              width: isCollapsed ? 26 : 'auto',
              height: 36,
              flex: isCollapsed ? '0 0 26px' : '1 1 auto',
              minWidth: 0,
              borderRadius: 10,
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
              width: 28,
              height: 28,
              borderRadius: 8,
              background: 'rgba(212, 196, 168, 0.12)',
              border: '1px solid rgba(212, 196, 168, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              <BookOpen size={15} strokeWidth={2.2} style={{ color: 'var(--sand)' }} aria-hidden="true" />
            </div>
            {!isCollapsed && (
              <span style={{
                fontFamily: 'var(--font-serif)',
                fontWeight: 700,
                fontSize: 19,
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
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(212,196,168,0.18)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--sand)',
                flexShrink: 0,
                transition: 'background 0.15s ease',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.14)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
            >
              <X size={17} aria-hidden="true" />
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
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(212,196,168,0.18)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--sand)',
                flexShrink: 0,
                transition: 'background 0.15s ease',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.14)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
            >
              {isCollapsed ? <ChevronsRight size={17} aria-hidden="true" /> : <ChevronsLeft size={17} aria-hidden="true" />}
            </button>
          )}
        </div>

        {/* Grouped Nav items */}
        <nav style={{ flex: 1, overflowY: 'auto', padding: '12px 0' }}>
          {navGroups.map((group, groupIdx) => (
            <div key={group.section} style={{ marginTop: groupIdx === 0 ? 0 : 12 }}>
              {!isCollapsed ? (
                <div style={{
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: 'rgba(212, 196, 168, 0.85)',
                  padding: '0 20px 6px',
                  userSelect: 'none',
                }}>
                  {group.section}
                </div>
              ) : (
                groupIdx > 0 && (
                  <div
                    aria-hidden="true"
                    style={{
                      height: 1,
                      background: 'rgba(212, 196, 168, 0.1)',
                      margin: '8px 14px',
                    }}
                  />
                )
              )}

              {group.items.map(({ to, icon: Icon, label, exact, badge }) => (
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
                    gap: 11,
                    padding: isCollapsed ? '9px 0' : '8px 12px',
                    margin: isCollapsed ? '2px 10px' : '2px 12px',
                    borderRadius: 10,
                    textDecoration: 'none',
                    fontSize: 13.5,
                    fontWeight: isActive ? 600 : 450,
                    fontFamily: 'var(--font-sans)',
                    color: isActive ? 'var(--on-dark)' : 'rgba(244,241,222,0.82)',
                    background: isActive ? 'rgba(65, 90, 119, 0.42)' : 'transparent',
                    boxShadow: isActive ? 'inset 3px 0 0 var(--sand)' : 'none',
                    position: 'relative',
                    overflow: 'hidden',
                    whiteSpace: 'nowrap',
                    justifyContent: isCollapsed ? 'center' : 'flex-start',
                    transition: 'background 0.15s ease, color 0.15s ease',
                  })}
                  onMouseEnter={e => {
                    if (!e.currentTarget.className.includes('active')) {
                      e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
                      e.currentTarget.style.color = 'var(--on-dark)';
                    }
                  }}
                  onMouseLeave={e => {
                    if (!e.currentTarget.className.includes('active')) {
                      e.currentTarget.style.background = 'transparent';
                      e.currentTarget.style.color = 'rgba(244,241,222,0.82)';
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
                        color: isActive ? 'var(--sand)' : 'inherit',
                      }}>
                        <Icon size={17} strokeWidth={isActive ? 2.2 : 1.8} aria-hidden="true" />
                      </div>
                      {!isCollapsed && (
                        <span style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
                          {badge && unread > 0 && (
                            <span style={{
                              background: 'var(--crit-bg)',
                              color: 'var(--crit-fg)',
                              fontSize: 10.5,
                              fontWeight: 700,
                              lineHeight: 1,
                              padding: '3px 7px',
                              borderRadius: 'var(--radius-pill)',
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
                            right: 11,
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
            </div>
          ))}
        </nav>

        {/* Role switcher */}
        {hasMultiRoles && !isCollapsed && (
          <div style={{
            margin: '0 12px 10px',
            padding: '10px 12px',
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(212,196,168,0.1)',
            borderRadius: 10,
          }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(212,196,168,0.85)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>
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
                padding: '6px 8px',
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
          borderTop: '1px solid rgba(212,196,168,0.1)',
          padding: isCollapsed ? '12px 8px' : '12px',
        }}>
          <div style={{
            display: 'flex',
            flexDirection: isCollapsed ? 'column' : 'row',
            alignItems: 'center',
            justifyContent: isCollapsed ? 'center' : 'space-between',
            gap: isCollapsed ? 8 : 10,
            padding: isCollapsed ? 0 : '8px 10px',
            borderRadius: isCollapsed ? 0 : 12,
            background: isCollapsed ? 'transparent' : 'rgba(255, 255, 255, 0.04)',
            border: isCollapsed ? 'none' : '1px solid rgba(212, 196, 168, 0.1)',
          }}>
            {user && (
              <Link
                to="/profile"
                aria-label="Open profile"
                title={isCollapsed ? `${displayName} (${ROLE_LABEL[activeRole] || activeRole})` : 'View profile'}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  flex: isCollapsed ? '0 0 auto' : 1,
                  minWidth: 0,
                  textDecoration: 'none',
                  borderRadius: 8,
                  padding: '2px 4px',
                }}
              >
                <div
                  aria-hidden="true"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    background: 'var(--accent)',
                    border: '1.5px solid rgba(212, 196, 168, 0.3)',
                    color: 'var(--on-dark)',
                    fontSize: 11.5,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {getInitials(displayName)}
                </div>
                {!isCollapsed && (
                  <div style={{ flex: 1, overflow: 'hidden', minWidth: 0 }}>
                    <div style={{
                      fontSize: 13, fontWeight: 600,
                      color: 'var(--on-dark)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      lineHeight: 1.25,
                    }}>{displayName}</div>
                    <div style={{ fontSize: 11, color: 'rgba(244,241,222,0.78)', textTransform: 'capitalize', lineHeight: 1.25 }}>
                      {ROLE_LABEL[activeRole] || activeRole}
                    </div>
                  </div>
                )}
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              style={{
                width: 34,
                height: 34,
                minWidth: 34,
                minHeight: 34,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(212,196,168,0.14)',
                borderRadius: 8,
                cursor: 'pointer',
                color: 'rgba(244,241,222,0.72)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                transition: 'background 0.15s ease, color 0.15s ease',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.14)';
                e.currentTarget.style.color = 'var(--on-dark)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
                e.currentTarget.style.color = 'rgba(244,241,222,0.72)';
              }}
            >
              <LogOut size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main area ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, height: '100vh', overflow: 'hidden' }}>

        {/* Mobile-only top bar (profile icon moved to bottom-left sidebar) */}
        {isMobile && (
        <header style={{
          height: 'var(--topbar-h)',
          background: 'var(--bg)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          padding: '0 var(--space-4)',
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

          <div style={{ flex: 1 }} />

          {isMobile && (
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
          )}

          {/* User Menu */}
          <div ref={userMenuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              aria-label="User menu"
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              onClick={() => setUserMenuOpen((prev) => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '4px 10px 4px 4px',
                borderRadius: 'var(--radius-pill)',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--ink-900)',
                cursor: 'pointer',
                fontFamily: 'var(--font-sans)',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: 'var(--accent)',
                  color: 'var(--on-dark)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                {getInitials(displayName)}
              </span>
              {!isMobile && (
                <span style={{ maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {displayName}
                </span>
              )}
              <ChevronDown size={14} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />
            </button>

            {userMenuOpen && (
              <div
                role="menu"
                aria-label="User account menu"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  right: 0,
                  minWidth: 230,
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-card)',
                  boxShadow: 'var(--shadow-card)',
                  padding: '6px 0',
                  zIndex: 60,
                }}
              >
                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-900)' }}>
                    {displayName}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {ROLE_LABEL[activeRole] || activeRole}
                  </div>
                </div>

                <Link
                  role="menuitem"
                  to="/profile"
                  onClick={() => setUserMenuOpen(false)}
                  style={userMenuItemStyle}
                >
                  <User size={14} aria-hidden="true" />
                  <span>Profile</span>
                </Link>

                <Link
                  role="menuitem"
                  to="/profile?tab=account"
                  onClick={() => setUserMenuOpen(false)}
                  style={userMenuItemStyle}
                >
                  <Settings size={14} aria-hidden="true" />
                  <span>Preferences</span>
                </Link>

                {hasMultiRoles && (
                  <div style={{ borderTop: '1px solid var(--border)', marginTop: 4, paddingTop: 4 }}>
                    <div style={{ padding: '4px 14px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>
                      Switch role
                    </div>
                    {allowedRoles.map((r) => (
                      <button
                        key={r}
                        type="button"
                        role="menuitemradio"
                        aria-checked={activeRole === r}
                        onClick={() => {
                          switchRole(r);
                          setUserMenuOpen(false);
                        }}
                        style={{
                          ...userMenuItemStyle,
                          width: '100%',
                          background: 'transparent',
                          border: 'none',
                          textAlign: 'left',
                          cursor: 'pointer',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>{ROLE_LABEL[r] || r}</span>
                        {activeRole === r && <Check size={14} aria-hidden="true" style={{ color: 'var(--accent)' }} />}
                      </button>
                    ))}
                  </div>
                )}

                <div style={{ borderTop: '1px solid var(--border)', marginTop: 4, paddingTop: 4 }}>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      handleLogout();
                    }}
                    style={{
                      ...userMenuItemStyle,
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      textAlign: 'left',
                      cursor: 'pointer',
                      color: 'var(--crit-fg)',
                    }}
                  >
                    <LogOut size={14} aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>
        )}

        <main style={{ flex: 1, overflowY: 'auto', padding: isMobile ? 'var(--space-4)' : 'var(--space-6) var(--space-8)' }}>
          <PageBackButton />
          <Outlet />
        </main>
      </div>
      <NotificationToast activeRole={activeRole} userId={user?.id} />
    </div>
  );
}

const userMenuItemStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '8px 14px',
  fontSize: 13,
  fontWeight: 500,
  color: 'var(--ink-900)',
  textDecoration: 'none',
  fontFamily: 'var(--font-sans)',
};
