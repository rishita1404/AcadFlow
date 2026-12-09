import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { dashboardApi } from '../../api/endpoints.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import { formatAttendanceAdvice, formatPct } from '../../utils/format.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SummaryStrip from '../../components/ui/SummaryStrip.jsx';
import Section from '../../components/ui/Section.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import Button from '../../components/ui/Button.jsx';
import { Skeleton, ErrorState } from '../../components/ui/Skeleton.jsx';
import { Calendar, CalendarDays, Search, AlertTriangle, CheckCircle2, Clock, MoreHorizontal, X } from 'lucide-react';

function formatAttendedLabel(c) {
  const parts = [];
  if (c.dl_counted > 0) parts.push(`${c.dl_counted} DL`);
  if (c.ml_counted > 0) parts.push(`${c.ml_counted} ML`);
  return `${c.attended ?? 0} of ${c.held ?? 0} attended${parts.length ? ` (${parts.join(', ')} included)` : ''}`;
}

export default function StudentAttendance() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [actionCourse, setActionCourse] = useState(null);
  const searchTerm = searchParams.get('q') || '';

  const { data: dash, isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ['student-dashboard'],
    queryFn: () => dashboardApi.getDashboard().then(r => r.data),
  });

  const handleSearch = (val) => {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      if (val) p.set('q', val);
      else p.delete('q');
      return p;
    }, { replace: true });
  };

  if (isLoading) {
    return (
      <div style={{ maxWidth: 1440, margin: '0 auto' }}>
        <Skeleton lines={2} />
        <Skeleton lines={8} />
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error?.response?.data?.detail || error.message} retry={() => window.location.reload()} />;
  }

  const courses = dash?.courses || [];
  const targetPct = dash?.attendance_threshold ?? 75;
  const overallPct = dash?.overall_attendance_pct != null ? Number(dash.overall_attendance_pct).toFixed(1) : '—';
  const onTrackCount = courses.filter(c => !c.insufficient_data && c.attendance_pct != null && Number(c.attendance_pct) >= targetPct).length;
  const recoverableBelowCount = courses.filter(c => !c.insufficient_data && c.attendance_pct != null && Number(c.attendance_pct) < targetPct && (c.buffer == null || c.buffer >= 0)).length;
  const unrecoverableCount = courses.filter(c => !c.insufficient_data && c.buffer != null && c.buffer < 0).length;
  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined;

  const columns = [
    {
      key: 'code',
      label: 'Subject',
      sortValue: (c) => `${c.code} ${c.name}`,
      render: (_, c) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--ink-900)' }}>{c.code} · {c.name}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Planned semester classes: {c.total_classes ?? '—'}</div>
        </div>
      ),
    },
    {
      key: 'attendance_pct',
      label: 'Attendance %',
      numeric: true,
      sortValue: (c) => c.attendance_pct ?? -1,
      render: (val) => {
        const pct = val != null ? Number(val).toFixed(1) : '—';
        const isSafe = val != null && Number(val) >= 75;
        return (
          <strong style={{ fontSize: 15, color: val == null ? 'var(--text-muted)' : (isSafe ? 'var(--ok-fg)' : 'var(--crit-fg)') }}>
            {pct}{val != null ? '%' : ''}
          </strong>
        );
      },
    },
    {
      key: 'attended',
      label: 'Attended',
      sortValue: (c) => c.attended ?? 0,
      render: (_, c) => (
        <div style={{ fontSize: 13, color: 'var(--ink-900)', fontWeight: 600 }}>
          {formatAttendedLabel(c)}
        </div>
      ),
    },
    {
      key: 'buffer',
      label: 'Eligibility & Cushion',
      sortValue: (c) => c.buffer ?? -999,
      render: (_, c) => {
        const isUnrec = !c.insufficient_data && c.buffer != null && c.buffer < 0;
        return (
          <div style={{ fontWeight: 600, color: isUnrec ? 'var(--crit-fg)' : 'var(--ink-900)' }}>
            {formatAttendanceAdvice(c, targetPct)}
          </div>
        );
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
          <Button
            variant="primary"
            size="sm"
            icon={<Calendar size={13} />}
            onClick={() => navigate(`/student/calendar?course_id=${c.course_id}&course_code=${c.code}`)}
          >
            Calendar
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/student/calendar?course_id=${c.course_id}&course_code=${c.code}&plan=1`)}
          >
            Impact Preview
          </Button>
        </div>
      ),
    },
  ];

  const filteredCourses = searchTerm.trim()
    ? courses.filter(c => `${c.code} ${c.name}`.toLowerCase().includes(searchTerm.trim().toLowerCase()))
    : courses;

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
          <div>
            <h1 className="mob-reg-title">Attendance</h1>
            <div className="mob-reg-sub">
              Overall {overallPct}% · {onTrackCount} on track · {recoverableBelowCount} recoverable · {unrecoverableCount} can&apos;t reach
            </div>
          </div>
          <Link to="/student/calendar" className="mob-btn-secondary" style={{ minHeight: 40, padding: '0 12px', flexShrink: 0 }}>
            <CalendarDays size={16} /> Calendar
          </Link>
        </div>

        <div style={{ position: 'relative', margin: '12px 0 8px' }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: 14, color: 'var(--text-muted)', pointerEvents: 'none' }} />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Filter by code or subject..."
            aria-label="Filter subjects"
            className="mob-input"
            style={{ paddingLeft: 36 }}
          />
        </div>

        <div className="mob-reg-list">
          {filteredCourses.length === 0 ? (
            <div className="mob-empty">
              {courses.length === 0 ? 'No enrolled subjects yet.' : 'No matching subjects found.'}
            </div>
          ) : (
            filteredCourses.map((c) => {
              const pct = Number(c.attendance_pct ?? 0);
              const isUnrec = !c.insufficient_data && c.buffer != null && c.buffer < 0;
              const isSafe = !c.insufficient_data && pct >= targetPct;
              const advice = formatAttendanceAdvice(c, targetPct);
              const barColor = isUnrec ? 'var(--crit-fg)' : isSafe ? 'var(--ok-fg)' : 'var(--watch-fg)';
              const StatusIcon = isUnrec ? AlertTriangle : isSafe ? CheckCircle2 : Clock;
              return (
                <div key={c.course_id} className="mob-reg-row" style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/student/courses/${c.course_id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/student/courses/${c.course_id}`); } }}
                    style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>
                        {c.code} · {c.name}
                      </div>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 15, fontWeight: 800, color: barColor, flexShrink: 0 }}>
                        <StatusIcon size={15} />
                        {formatPct(c.attendance_pct)}
                      </span>
                    </div>
                    <div className="mob-att-bar-wrap">
                      <div className="mob-att-bar-fill" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: barColor }} />
                      <div className="mob-att-bar-marker" style={{ left: `${targetPct}%` }} title={`${targetPct}% target`} />
                    </div>
                    <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>
                      {formatAttendedLabel(c)}
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: isUnrec ? 'var(--crit-fg)' : 'var(--ink-900)', marginTop: 2 }}>
                      {advice}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Actions for ${c.code}`}
                    className="mob-icon-btn"
                    onClick={() => setActionCourse(c)}
                    style={{ flexShrink: 0 }}
                  >
                    <MoreHorizontal size={18} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {actionCourse && (
          <div className="mob-sheet-backdrop" onClick={() => setActionCourse(null)}>
            <div className="mob-sheet" role="dialog" aria-label={`${actionCourse.code} actions`} onClick={(e) => e.stopPropagation()}>
              <div className="mob-sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, margin: 0, color: 'var(--ink-900)' }}>
                  {actionCourse.code} · {actionCourse.name}
                </h2>
                <button type="button" className="mob-icon-btn" aria-label="Close" onClick={() => setActionCourse(null)}>
                  <X size={18} />
                </button>
              </div>
              <button
                type="button"
                className="mob-sheet-item"
                onClick={() => { navigate(`/student/courses/${actionCourse.course_id}`); setActionCourse(null); }}
              >
                Open Course Detail
              </button>
              <button
                type="button"
                className="mob-sheet-item"
                onClick={() => { navigate(`/student/calendar?course_id=${actionCourse.course_id}&course_code=${actionCourse.code}`); setActionCourse(null); }}
              >
                <Calendar size={16} /> Open Subject Calendar
              </button>
              <button
                type="button"
                className="mob-sheet-item"
                onClick={() => { navigate(`/student/calendar?course_id=${actionCourse.course_id}&course_code=${actionCourse.code}&plan=1`); setActionCourse(null); }}
              >
                <CalendarDays size={16} /> Impact Preview
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 'var(--space-8)', color: 'var(--text)' }}>
      <PageHeader
        title="Subject Attendance & Impact Preview"
        badge={(
          <span style={{
            background: 'var(--surface)', padding: '3px 10px', borderRadius: 'var(--radius-pill)',
            fontSize: 11, fontWeight: 700, color: 'var(--accent)', border: '1px solid var(--border)',
          }}>
            Semester 5 (2026) · July 1 – Dec 15
          </span>
        )}
        description="Track per-subject attendance, DL/ML credit, reserve cushion, and launch the subject calendar or impact preview."
        lastUpdated={lastUpdated}
        actions={(
          <Button variant="primary" icon={<CalendarDays size={16} />} onClick={() => navigate('/student/calendar')}>
            Open Full Calendar
          </Button>
        )}
      />

      <SummaryStrip
        items={[
          { label: 'Overall Attendance', value: `${overallPct}%`, color: Number(overallPct) >= targetPct ? 'var(--ok-fg)' : 'var(--crit-fg)' },
          { label: `On Track (≥ ${targetPct}%)`, value: onTrackCount, color: 'var(--ok-fg)' },
          { label: 'Below Target (Recoverable)', value: recoverableBelowCount, color: recoverableBelowCount > 0 ? 'var(--watch-fg)' : 'var(--text)' },
          { label: `Can't Reach ${targetPct}%`, value: unrecoverableCount, color: unrecoverableCount > 0 ? 'var(--crit-fg)' : 'var(--text)' },
        ]}
      />

      <Section title="Subject Breakdown" divider={false}>
        <DataTable
          columns={columns}
          rows={courses}
          searchable
          searchPlaceholder="Filter by subject code or title..."
          searchValue={searchTerm}
          onSearchChange={handleSearch}
          paginated={false}
          emptyTitle="No matching subjects"
          emptyMessage="Clear the search box to see all enrolled subjects."
        />
      </Section>
    </div>
  );
}
