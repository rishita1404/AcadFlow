import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { dashboardApi, tasksApi, timetableApi, noticeApi } from '../../api/endpoints.js';
import { useAuth } from '../../app/AuthContext.jsx';
import useIsMobile from '../../hooks/useIsMobile.js';
import { formatPct } from '../../utils/format.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SummaryStrip from '../../components/ui/SummaryStrip.jsx';
import Section, { ShowMore } from '../../components/ui/Section.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import { Skeleton, ErrorState } from '../../components/ui/Skeleton.jsx';
import Button from '../../components/ui/Button.jsx';
import { Calendar, AlertTriangle, AlertCircle, BookOpen, CalendarCheck2, ChevronDown, ChevronUp } from 'lucide-react';

function combineWarningsByCourse(warnings = []) {
  const byKey = new Map();
  const sevRank = { critical: 3, high: 2, medium: 1, low: 0 };
  const cleanText = (str = '') =>
    String(str)
      .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '')
      .replace(/\(buffer\s*=\s*-?\d+\)/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

  for (const w of warnings) {
    const key = w.course_code || w.course_id || w.title || 'general';
    const existing = byKey.get(key);
    const title = cleanText(w.title);
    const msg = cleanText(w.message);
    if (!existing) {
      byKey.set(key, {
        key,
        courseCode: w.course_code,
        severity: w.severity || 'medium',
        title,
        messages: msg ? [msg] : [],
      });
    } else {
      if ((sevRank[w.severity] || 0) > (sevRank[existing.severity] || 0)) {
        existing.severity = w.severity;
        existing.title = title;
      }
      if (msg && !existing.messages.includes(msg)) {
        existing.messages.push(msg);
      }
    }
  }
  return Array.from(byKey.values());
}

export default function StudentHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [alertsExpanded, setAlertsExpanded] = useState(false);

  const { data: dash, isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ['student-dashboard'],
    queryFn: () => dashboardApi.getDashboard().then(r => r.data),
  });

  const { data: warnings = [] } = useQuery({
    queryKey: ['student-warnings'],
    queryFn: () => dashboardApi.getWarnings().then(r => r.data),
    refetchInterval: 60_000,
  });

  const { data: tasks = [] } = useQuery({
    queryKey: ['student-tasks-home'],
    queryFn: () => tasksApi.getMyTasks(7).then(r => r.data),
  });

  const { data: timetable = [] } = useQuery({
    queryKey: ['student-timetable'],
    queryFn: () => timetableApi.getMyTimetable().then(r => r.data),
  });

  const { data: notices = [] } = useQuery({
    queryKey: ['student-notices'],
    queryFn: () => noticeApi.getMyNotices().then(r => r.data).catch(() => []),
  });

  if (isLoading) {
    return (
      <div style={{ maxWidth: 1440, margin: '0 auto', display: 'grid', gap: 'var(--space-6)' }}>
        <Skeleton lines={2} />
        <Skeleton lines={6} />
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error?.response?.data?.detail || error.message} retry={() => window.location.reload()} />;
  }

  const courses = dash?.courses || [];
  let worstBand = 'Safe';
  for (const c of courses) {
    if (c.risk_band === 'Critical') { worstBand = 'Critical'; break; }
    if (c.risk_band === 'At risk') { worstBand = 'At risk'; }
    else if (c.risk_band === 'Watch' && worstBand !== 'At risk') { worstBand = 'Watch'; }
  }

  const activeNotices = notices.filter(n => n.status !== 'archived' && n.status !== 'withdrawn');
  const unreadNoticesCount = activeNotices.filter(n => !n.seen).length;
  const pendingTasks = tasks.filter(t => !t.submitted);
  const groupedWarnings = combineWarningsByCourse(warnings);
  const todayDayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()];
  const todayClasses = timetable.filter(s => s.day_name === todayDayName || s.day === (new Date().getDay() - 1));
  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined;

  const courseColumns = [
    {
      key: 'code',
      label: 'Subject',
      sortValue: (c) => `${c.code} ${c.name}`,
      render: (_, c) => (
        <div>
          <Link to={`/student/courses/${c.course_id}`} style={{ fontWeight: 700, color: 'var(--ink-900)', textDecoration: 'none' }}>
            {c.code} · {c.name}
          </Link>
        </div>
      ),
    },
    {
      key: 'attendance_pct',
      label: 'Attendance',
      numeric: true,
      sortValue: (c) => c.attendance_pct ?? -1,
      render: (val) => (
        <strong style={{ color: val != null && val < 75 ? 'var(--crit-fg)' : 'var(--ink-900)' }}>
          {formatPct(val)}
        </strong>
      ),
    },
    {
      key: 'attended',
      label: 'Attended / Held',
      numeric: true,
      sortValue: (c) => c.attended ?? 0,
      render: (_, c) => `${c.attended ?? 0} / ${c.held ?? 0}`,
    },
    {
      key: 'buffer',
      label: 'Buffer / Needed',
      sortValue: (c) => c.buffer ?? -999,
      render: (_, c) => {
        if (c.insufficient_data) return <span style={{ color: 'var(--text-muted)' }}>Not enough data yet</span>;
        if (c.still_need > 0 && (c.buffer == null || c.buffer < 0)) {
          return <span style={{ color: 'var(--crit-fg)', fontWeight: 600 }}>Need {c.still_need} · Not recoverable alone</span>;
        }
        if (c.buffer === 0) return <span style={{ color: 'var(--risk-fg)', fontWeight: 600 }}>0 cushion · Must attend next</span>;
        return <span style={{ color: 'var(--ok-fg)', fontWeight: 600 }}>Cushion: {c.buffer} classes</span>;
      },
    },
    {
      key: 'risk_band',
      label: 'Status',
      render: (val) => <StatusBadge band={val} size="sm" />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (_, c) => (
        <div style={{ display: 'inline-flex', gap: 6 }}>
          <Button variant="text" size="sm" onClick={() => navigate(`/student/courses/${c.course_id}`)}>
            Details
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate(`/student/calendar?course_id=${c.course_id}&course_code=${c.code}&plan=1`)}>
            Impact Preview
          </Button>
        </div>
      ),
    },
  ];

  if (isMobile) {
    const targetPct = dash?.attendance_threshold ?? 75;
    const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();

    const parseSlotRange = (label = '') => {
      const m = String(label).match(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/);
      if (!m) return null;
      return {
        start: Number(m[1]) * 60 + Number(m[2]),
        end: Number(m[3]) * 60 + Number(m[4]),
      };
    };

    let highlightedIdx = todayClasses.findIndex((s) => {
      const r = parseSlotRange(s.period_label);
      return r && nowMinutes >= r.start && nowMinutes <= r.end;
    });
    let highlightTag = 'Now';
    if (highlightedIdx === -1) {
      highlightedIdx = todayClasses.findIndex((s) => {
        const r = parseSlotRange(s.period_label);
        return r && nowMinutes < r.start;
      });
      highlightTag = 'Next';
    }
    if (highlightedIdx === -1 && todayClasses.length > 0) {
      highlightedIdx = 0;
      highlightTag = 'Next';
    }

    const lowCoursesCount = courses.filter((c) => !c.insufficient_data && (c.buffer == null || c.buffer < 0 || (c.attendance_pct ?? 100) < targetPct)).length;

    const getPlainAdvice = (c) => {
      if (c.insufficient_data) return 'Building record';
      if (c.buffer != null && c.buffer > 0) return `Can miss ${c.buffer}`;
      if (c.buffer === 0) return 'Attend next class';
      if (c.still_need > 0) return `Attend next ${c.still_need}`;
      return 'Talk to mentor';
    };

    return (
      <div style={{ fontSize: 15, color: 'var(--ink-900)' }}>
        {/* Flat Register Header */}
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">
            {dash?.name?.split(' ')[0] || user?.name?.split(' ')[0] || 'Student'}
          </h1>
          <div className="mob-reg-sub">
            {dash?.roll_no || '—'} · Overall {formatPct(dash?.overall_attendance_pct)} · {pendingTasks.length} due
          </div>
        </div>

        {/* Grouped Action Card (only when warnings exist) */}
        {groupedWarnings.length > 0 && (
          <div
            className="mob-card"
            style={{ marginTop: 12, padding: '12px 14px', boxShadow: 'none' }}
          >
            <button
              type="button"
              onClick={() => setAlertsExpanded((v) => !v)}
              style={{
                width: '100%',
                minHeight: 44,
                background: 'transparent',
                border: 'none',
                padding: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                textAlign: 'left',
                cursor: 'pointer',
                color: 'var(--crit-fg)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 700 }}>
                <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>
                  {lowCoursesCount > 0
                    ? `${lowCoursesCount} ${lowCoursesCount === 1 ? 'course needs' : 'courses need'} attention to reach ${targetPct}%. Talk to your mentor.`
                    : `${groupedWarnings.length} academic ${groupedWarnings.length === 1 ? 'alert' : 'alerts'} to review.`}
                </span>
              </div>
              {alertsExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>

            {alertsExpanded && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {groupedWarnings.map((w) => (
                  <div key={w.key} style={{ fontSize: 14, color: 'var(--ink-900)' }}>
                    <strong>{w.title}</strong>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                      {w.messages[0]}
                    </div>
                  </div>
                ))}
                <Link
                  to="/student/risk"
                  style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent)', textDecoration: 'none', marginTop: 4 }}
                >
                  Open Risk Details →
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Today Timeline */}
        <div className="mob-reg-section-head">
          <h2 className="mob-reg-section-title">Today — {todayDayName}</h2>
          <Link to="/student/timetable" style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)', textDecoration: 'none' }}>Timetable →</Link>
        </div>
        <div className="mob-reg-list">
          {todayClasses.length === 0 ? (
            <div className="mob-reg-row" style={{ color: 'var(--text-muted)', fontSize: 15 }}>
              No classes scheduled today.
            </div>
          ) : (
            todayClasses.map((s, idx) => {
              const isCurrentOrNext = idx === highlightedIdx;
              return (
                <div
                  key={s.id}
                  className={`mob-reg-row ${isCurrentOrNext ? 'is-highlight' : ''}`}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: isCurrentOrNext ? 700 : 600, color: 'var(--ink-900)' }}>
                      {s.course_short_name || s.short_name || s.course_code} · {s.course_name}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                      {s.period_label} · {s.room_name || 'Room 101'}
                    </div>
                  </div>
                  {isCurrentOrNext && (
                    <span style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '3px 8px',
                      borderRadius: 6,
                      background: 'var(--ink-900)',
                      color: 'var(--on-dark)',
                      flexShrink: 0,
                    }}>
                      {highlightTag}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Courses Register with Attendance Bar + Target Marker + Plain Advice */}
        <div className="mob-reg-section-head">
          <h2 className="mob-reg-section-title">Courses ({targetPct}% target)</h2>
          <Link to="/student/attendance" style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)', textDecoration: 'none' }}>Details →</Link>
        </div>
        <div className="mob-reg-list">
          {courses.map((c) => {
            const pct = c.attendance_pct != null ? Math.max(0, Math.min(100, Number(c.attendance_pct))) : 0;
            const belowTarget = c.attendance_pct != null && c.attendance_pct < targetPct;
            const advice = getPlainAdvice(c);
            return (
              <div
                key={c.course_id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/student/courses/${c.course_id}`)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') navigate(`/student/courses/${c.course_id}`); }}
                className="mob-reg-row"
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>
                    {c.code} · {c.name}
                  </span>
                  <span style={{ fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: belowTarget ? 'var(--crit-fg)' : 'var(--ink-900)', flexShrink: 0 }}>
                    {formatPct(c.attendance_pct)}
                  </span>
                </div>

                <div className="mob-att-bar-wrap" aria-hidden="true">
                  <div
                    className="mob-att-bar-fill"
                    style={{
                      width: `${pct}%`,
                      background: belowTarget ? 'var(--crit-fg)' : 'var(--ok-bg)',
                    }}
                  />
                  <div className="mob-att-bar-marker" style={{ left: `${targetPct}%` }} title={`${targetPct}% target`} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                  <span style={{ color: 'var(--text-muted)' }}>{c.attended ?? 0}/{c.held ?? 0} attended</span>
                  <span style={{ fontWeight: 700, color: belowTarget ? 'var(--crit-fg)' : c.buffer === 0 ? 'var(--risk-fg)' : 'var(--ink-900)' }}>
                    {advice}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Upcoming Deadlines (compact register) */}
        {pendingTasks.length > 0 && (
          <>
            <div className="mob-reg-section-head">
              <h2 className="mob-reg-section-title">Due Soon</h2>
              <Link to="/student/tasks" style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)', textDecoration: 'none' }}>All Tasks →</Link>
            </div>
            <div className="mob-reg-list">
              {pendingTasks.slice(0, 3).map((t) => (
                <div
                  key={`${t.type}-${t.id}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate(t.type === 'notice' ? '/student/notices' : `/student/assignments/${t.id}`)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') navigate(t.type === 'notice' ? '/student/notices' : `/student/assignments/${t.id}`); }}
                  className="mob-reg-row"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-900)' }}>{t.title}</div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.course_code} · {t.due_at?.slice(0, 10) || '—'}</div>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 700, color: t.days_remaining <= 2 ? 'var(--crit-fg)' : 'var(--accent)', whiteSpace: 'nowrap' }}>
                    {t.days_remaining != null ? (t.days_remaining < 0 ? `${Math.abs(t.days_remaining)}d late` : `${t.days_remaining}d left`) : 'Open →'}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 'var(--space-8)' }}>
      <PageHeader
        title={`Welcome back, ${dash?.name?.split(' ')[0] || user?.name?.split(' ')[0] || 'Student'}`}
        badge={<StatusBadge band={worstBand} size="sm" />}
        description={`Roll No: ${dash?.roll_no || '—'} · ${dash?.total_courses ?? courses.length} courses enrolled`}
        lastUpdated={lastUpdated}
        actions={(
          <>
            <Button variant="secondary" size="sm" icon={<BookOpen size={14} />} onClick={() => navigate('/student/attendance')}>
              Attendance
            </Button>
            <Button variant="secondary" size="sm" icon={<CalendarCheck2 size={14} />} onClick={() => navigate('/student/leave')}>
              My Leave
            </Button>
            <Button variant="primary" size="sm" icon={<AlertTriangle size={14} />} onClick={() => navigate('/student/risk')}>
              Risk Details
            </Button>
          </>
        )}
      />

      {/* 1. Needs your attention */}
      {groupedWarnings.length > 0 && (
        <Section title="Needs Your Attention" style={{ marginBottom: 'var(--space-6)' }}>
          <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', background: 'var(--surface)', overflow: 'hidden' }}>
            {groupedWarnings.slice(0, 4).map((w, idx) => {
              const isDanger = w.severity === 'critical' || w.severity === 'high';
              return (
                <div
                  key={w.key}
                  style={{
                    padding: '12px 16px',
                    borderTop: idx > 0 ? '1px solid var(--border)' : 'none',
                    borderLeft: `4px solid ${isDanger ? 'var(--crit-fg)' : 'var(--risk-fg)'}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 'var(--space-3)',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13, color: isDanger ? 'var(--crit-fg)' : 'var(--ink-900)' }}>
                      {isDanger ? <AlertCircle size={15} aria-hidden="true" /> : <AlertTriangle size={15} aria-hidden="true" />}
                      <span>{w.title}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {w.messages.map((m, i) => <span key={i}>{m}</span>)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Button variant="secondary" size="sm" onClick={() => navigate('/student/risk')}>View Risk</Button>
                    <Button variant="text" size="sm" onClick={() => navigate('/student/calendar')}>Open Planner</Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {/* 2. Compact 4-figure summary strip */}
      <SummaryStrip
        items={[
          {
            label: 'Overall Attendance',
            value: formatPct(dash?.overall_attendance_pct),
            color: dash?.overall_attendance_pct != null && dash.overall_attendance_pct < 75 ? 'var(--crit-fg)' : 'var(--ok-fg)',
          },
          { label: 'Enrolled Courses', value: dash?.total_courses ?? courses.length },
          { label: 'Pending This Week', value: pendingTasks.length, color: pendingTasks.length > 0 ? 'var(--risk-fg)' : 'var(--ok-fg)' },
          { label: 'Unread Notices', value: unreadNoticesCount, color: unreadNoticesCount > 0 ? 'var(--accent)' : 'var(--text)' },
        ]}
      />

      {/* 3. Course Attendance & Buffer table */}
      <Section
        title="Course Attendance & Buffer"
        actions={(
          <Button variant="text" size="sm" icon={<Calendar size={14} />} onClick={() => navigate('/student/calendar')}>
            Impact Preview →
          </Button>
        )}
      >
        <DataTable
          columns={courseColumns}
          rows={courses}
          paginated={false}
          emptyTitle="No courses enrolled"
          emptyMessage="Your enrolled subjects will appear here."
        />
      </Section>

      {/* 4. Secondary lists in balanced 2-column layout without nested cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-8)', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          <Section
            title={`Today's Classes — ${todayDayName}`}
            divider={true}
            actions={<Link to="/student/timetable" style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>Full Timetable →</Link>}
          >
            {todayClasses.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>No classes scheduled for today.</p>
            ) : (
              <div style={{ borderTop: '1px solid var(--border)' }}>
                {todayClasses.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 0',
                      borderBottom: '1px solid var(--border)',
                      gap: 'var(--space-3)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--ink-900)' }}>
                        {s.course_short_name || s.short_name || s.course_code} · {s.course_name}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {s.room_name || 'Room 101'} · {s.teacher_name} · Section {s.section || 'A'}
                      </div>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {s.period_label}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section
            title="Recent Notices"
            divider={false}
            actions={<Link to="/student/notices" style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>All Notices →</Link>}
          >
            {activeNotices.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>No active announcements.</p>
            ) : (
              <div style={{ borderTop: '1px solid var(--border)' }}>
                {activeNotices.slice(0, 3).map((n) => (
                  <div
                    key={n.id}
                    onClick={() => navigate('/student/notices')}
                    style={{
                      padding: '10px 0',
                      borderBottom: '1px solid var(--border)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--ink-900)' }}>{n.title}</span>
                      {!n.seen && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)' }}>New</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      {n.sender_name || 'Faculty'} · {n.category}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>

        <div>
          <Section
            title="Due This Week"
            divider={false}
            actions={<Link to="/student/tasks" style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>View All →</Link>}
          >
            {tasks.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--ok-fg)', fontWeight: 600, margin: 0 }}>
                All caught up! No assignments due this week.
              </p>
            ) : (
              <div style={{ borderTop: '1px solid var(--border)' }}>
                {tasks.slice(0, 5).map((t) => (
                  <div
                    key={t.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 0',
                      borderBottom: '1px solid var(--border)',
                      gap: 'var(--space-3)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--ink-900)' }}>{t.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {t.course_code} · Due {t.due_at?.slice(0, 10)}
                      </div>
                    </div>
                    {t.submitted ? (
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--ok-fg)', background: 'var(--ok-bg)', padding: '3px 10px', borderRadius: 'var(--radius-pill)' }}>
                        Submitted
                      </span>
                    ) : (
                      <Button variant="primary" size="sm" onClick={() => navigate(`/student/assignments/${t.id}`)}>
                        Submit
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Section>

          <ShowMore label="Show pressure forecast summary" style={{ marginTop: 'var(--space-4)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
              <span>View daily deadline and attendance pressure on the interactive heatmap.</span>
              <Button variant="secondary" size="sm" onClick={() => navigate('/pressure')}>Open Heatmap</Button>
            </div>
          </ShowMore>
        </div>
      </div>
    </div>
  );
}
