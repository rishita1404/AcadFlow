import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { dashboardApi, tasksApi, timetableApi, noticeApi } from '../../api/endpoints.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { formatPct } from '../../utils/format.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SummaryStrip from '../../components/ui/SummaryStrip.jsx';
import Section, { ShowMore } from '../../components/ui/Section.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import { Skeleton, ErrorState } from '../../components/ui/Skeleton.jsx';
import Button from '../../components/ui/Button.jsx';
import { Calendar, AlertTriangle, BookOpen, CalendarCheck2 } from 'lucide-react';

export default function StudentHome() {
  const { user } = useAuth();
  const navigate = useNavigate();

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
      {warnings.length > 0 && (
        <Section title="Needs Your Attention" style={{ marginBottom: 'var(--space-6)' }}>
          <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', background: 'var(--surface)', overflow: 'hidden' }}>
            {warnings.slice(0, 3).map((w, idx) => {
              const isDanger = w.severity === 'critical' || w.severity === 'high';
              return (
                <div
                  key={idx}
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
                    <div style={{ fontWeight: 700, fontSize: 13, color: isDanger ? 'var(--crit-fg)' : 'var(--ink-900)' }}>
                      {w.title}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      {w.message}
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

      {/* 4. Secondary lists in clean 2-column layout without nested cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-8)', alignItems: 'start' }}>
        <Section
          title={`Today's Classes — ${todayDayName}`}
          divider={false}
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

        <div>
          <Section
            title="Due This Week"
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
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 'var(--space-3)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--ink-900)' }}>{n.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {n.sender_name} · {n.created_at?.slice(0, 10)}
                      </div>
                    </div>
                    {n.urgent && (
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--crit-fg)', background: 'var(--crit-bg)', padding: '2px 8px', borderRadius: 'var(--radius-pill)' }}>
                        Urgent
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            <ShowMore label="Show pressure forecast summary" style={{ marginTop: 'var(--space-4)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
                <span>View daily deadline and attendance pressure on the interactive heatmap.</span>
                <Button variant="secondary" size="sm" onClick={() => navigate('/pressure')}>Open Heatmap</Button>
              </div>
            </ShowMore>
          </Section>
        </div>
      </div>
    </div>
  );
}
