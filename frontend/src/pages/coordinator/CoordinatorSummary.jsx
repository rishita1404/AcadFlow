import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { coordinatorApi, facultyApi } from '../../api/endpoints.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import { formatPct } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SummaryStrip from '../../components/ui/SummaryStrip.jsx';
import Section from '../../components/ui/Section.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import Button from '../../components/ui/Button.jsx';
import { Skeleton, ErrorState } from '../../components/ui/Skeleton.jsx';
import { selectStyle } from '../../styles/pageStyles.js';

export default function CoordinatorSummary() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedBatch = searchParams.get('batch') || 'ALL';
  const selectedSemester = searchParams.get('sem') || 'ALL';

  const setParam = (key, val, defaultVal = 'ALL') => {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      if (!val || val === defaultVal) p.delete(key);
      else p.set(key, val);
      return p;
    }, { replace: true });
  };

  const { data: overview, isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ['coordinator-summary-overview'],
    queryFn: () => coordinatorApi.getSummary().then(r => r.data),
  });
  const { data: rawCourses = [] } = useQuery({
    queryKey: ['coordinator-courses'],
    queryFn: () => facultyApi.getCourses().then(r => r.data?.items || (Array.isArray(r.data) ? r.data : [])),
  });

  if (isLoading) return <Skeleton lines={10} />;
  if (error) {
    return <ErrorState message={`Failed to load coordinator summary: ${error.message}`} retry={() => window.location.reload()} />;
  }

  const courseList = overview?.courses && overview.courses.length > 0
    ? overview.courses
    : (Array.isArray(rawCourses) ? rawCourses : (rawCourses?.items || []));
  const courses = overview?.department_id
    ? courseList.filter(c => !c.department_id || c.department_id === overview.department_id)
    : courseList;

  const totalStudents = overview?.total_students ?? 0;
  const atRiskCount = overview?.at_risk_count ?? (overview?.students_at_risk_count ?? 0);
  const criticalCount = overview?.critical_count ?? 0;
  const watchCount = overview?.watch_count ?? 0;
  const safeCount = overview?.safe_count ?? Math.max(0, totalStudents - atRiskCount - criticalCount - watchCount);
  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined;

  const BAND_BLOCKS = [
    { label: 'On Track', sublabel: 'Safe', count: safeCount, bg: 'var(--ok-bg)', fg: 'var(--on-dark)' },
    { label: 'Keep an Eye', sublabel: 'Watch', count: watchCount, bg: 'var(--watch-bg)', fg: 'var(--watch-fg)' },
    { label: 'Needs Attention', sublabel: 'At Risk', count: atRiskCount, bg: 'var(--risk-bg)', fg: 'var(--risk-fg)' },
    { label: 'Priority Support', sublabel: 'Needs support', count: criticalCount, bg: 'var(--crit-bg)', fg: 'var(--crit-fg)' },
  ];

  const TOOLS = [
    { to: '/coordinator/deadlines', label: 'Deadline Load Heatmap', desc: 'Department week × course pressure matrix' },
    { to: '/coordinator/students', label: 'Students Directory', desc: 'Sanitized individual records with audit log' },
    { to: '/coordinator/teachers', label: 'Faculty Directory', desc: 'Workload, sections & course staff' },
    { to: '/coordinator/timetable', label: 'Timetable Manager', desc: 'Draft, room & teacher clash detection' },
  ];

  const courseColumns = [
    {
      key: 'code',
      label: 'Code',
      render: (val) => <strong style={{ color: 'var(--accent)' }}>{val}</strong>,
    },
    {
      key: 'name',
      label: 'Course Name',
      render: (val) => <span style={{ fontWeight: 600, color: 'var(--ink-900)' }}>{val}</span>,
    },
    {
      key: 'enrolled',
      label: 'Enrolled',
      numeric: true,
      sortValue: (c) => c.enrolled_count ?? c.enrolled ?? 0,
      render: (_, c) => c.enrolled_count ?? c.enrolled ?? 0,
    },
    {
      key: 'avg_attendance',
      label: 'Avg Attendance',
      numeric: true,
      sortValue: (c) => c.avg_attendance ?? c.avg_attendance_pct ?? -1,
      render: (_, c) => {
        const avg = c.avg_attendance ?? c.avg_attendance_pct;
        return (
          <strong style={{ color: avg != null && avg >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)' }}>
            {formatPct(avg)}
          </strong>
        );
      },
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (_, c) => (
        <Button variant="text" size="sm" onClick={() => navigate(`/faculty/courses/${c.id}/sections`)}>
          Compare Sections →
        </Button>
      ),
    },
  ];

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">Coordinator</h1>
          <div className="mob-reg-sub">
            {overview?.department_name || 'Computer Science & Engineering'} · {totalStudents} students
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
          {BAND_BLOCKS.map((b) => (
            <div key={b.label} className="mob-stat-tile">
              <div className="mob-stat-val">{b.count}</div>
              <div className="mob-stat-lbl">{b.label}</div>
            </div>
          ))}
        </div>

        <div className="mob-reg-section-head">
          <h2 className="mob-reg-section-title">Tools</h2>
        </div>
        <div className="mob-reg-list">
          {TOOLS.map((t) => (
            <Link
              key={t.to}
              to={t.to}
              className="mob-reg-row"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, textDecoration: 'none' }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{t.label}</div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>{t.desc}</div>
              </div>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent)', flexShrink: 0 }}>Open →</span>
            </Link>
          ))}
        </div>

        <div className="mob-reg-section-head">
          <h2 className="mob-reg-section-title">Courses ({courses.length})</h2>
        </div>
        <div className="mob-reg-list">
          {courses.length === 0 ? (
            <div className="mob-empty">No courses found.</div>
          ) : (
            courses.map((c) => {
              const avg = c.avg_attendance ?? c.avg_attendance_pct;
              return (
                <div
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  className="mob-reg-row"
                  onClick={() => navigate(`/faculty/courses/${c.id}/sections`)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty/courses/${c.id}/sections`); } }}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{c.code} · {c.name}</div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>{c.enrolled_count ?? c.enrolled ?? 0} enrolled</div>
                  </div>
                  <span style={{ fontSize: 15, fontWeight: 700, color: avg != null && avg >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)', flexShrink: 0 }}>
                    {formatPct(avg)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 'var(--space-8)' }}>
      <PageHeader
        title="Department Coordinator"
        badge={(
          <span style={{ fontSize: 11, background: 'var(--surface)', color: 'var(--accent)', padding: '3px 10px', borderRadius: 'var(--radius-pill)', fontWeight: 700, border: '1px solid var(--border)' }}>
            {overview?.department_name || 'Computer Science & Engineering'}
          </span>
        )}
        description="Aggregated academic intelligence, risk trends, deadline load, and faculty governance."
        lastUpdated={lastUpdated}
        actions={(
          <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
            <select aria-label="Filter by batch" value={selectedBatch} onChange={e => setParam('batch', e.target.value)} style={selectStyle}>
              <option value="ALL">All Batches</option>
              <option value="2023">Batch 2023</option>
              <option value="2024">Batch 2024</option>
            </select>
            <select aria-label="Filter by semester" value={selectedSemester} onChange={e => setParam('sem', e.target.value)} style={selectStyle}>
              <option value="ALL">All Semesters</option>
              <option value="SEM1">Semester 1</option>
              <option value="SEM2">Semester 2</option>
            </select>
            <Button variant="primary" size="sm" onClick={() => navigate('/dean/trends')}>
              Trends & Export
            </Button>
          </div>
        )}
      />

      {/* 1. Compact 4-figure summary strip */}
      <SummaryStrip
        items={[
          { label: 'Total Enrolled Students', value: totalStudents },
          {
            label: 'Average Attendance',
            value: formatPct(overview?.average_attendance_pct),
            color: overview?.average_attendance_pct != null && overview.average_attendance_pct >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)',
          },
          { label: 'Students At Risk', value: atRiskCount + criticalCount, color: 'var(--risk-fg)' },
          { label: 'Needs Support', value: criticalCount, color: 'var(--crit-fg)' },
        ]}
      />

      {/* 2. Cohort by Risk Band (single horizontal bar with dividers, not 4 boxes) */}
      <Section title="Department Cohort by Risk Band">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-input)',
            background: 'var(--surface)',
            overflow: 'hidden',
          }}
        >
          {BAND_BLOCKS.map(({ label, count, bg, fg }, idx) => (
            <div
              key={label}
              style={{
                padding: '14px 18px',
                borderLeft: idx > 0 ? '1px solid var(--border)' : 'none',
                borderTop: `3px solid ${bg}`,
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, color: fg === 'var(--ok-fg)' ? 'var(--ink-900)' : fg, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {label}
              </div>
              <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--ink-900)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
                {count}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                {totalStudents > 0 ? Math.round((count / totalStudents) * 100) : 0}% of cohort
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* 3. Coordinator Tools as compact divider rows */}
      <Section title="Quick Governance Links">
        <div style={{ borderTop: '1px solid var(--border)' }}>
          {TOOLS.map(({ to, label, desc }) => (
            <Link
              key={to}
              to={to}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 4px',
                borderBottom: '1px solid var(--border)',
                textDecoration: 'none',
                color: 'var(--ink-900)',
              }}
            >
              <div>
                <strong style={{ fontSize: 14, color: 'var(--ink-900)' }}>{label}</strong>
                <span style={{ fontSize: 13, color: 'var(--text-muted)', marginLeft: 12 }}>{desc}</span>
              </div>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>Open →</span>
            </Link>
          ))}
        </div>
      </Section>

      {/* 4. Department Courses Standing */}
      <Section title="Department Courses Standing" divider={false}>
        <DataTable
          columns={courseColumns}
          rows={courses.map(c => ({ ...c, key: c.id }))}
          searchable
          searchPlaceholder="Filter department courses..."
          paginated={false}
          emptyTitle="No courses recorded"
          emptyMessage="Department courses will appear here."
        />
      </Section>
    </div>
  );
}
