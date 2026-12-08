import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { dashboardApi } from '../../api/endpoints.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SummaryStrip from '../../components/ui/SummaryStrip.jsx';
import Section from '../../components/ui/Section.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import Button from '../../components/ui/Button.jsx';
import { Skeleton, ErrorState } from '../../components/ui/Skeleton.jsx';
import { Calendar, CalendarDays } from 'lucide-react';

export default function StudentAttendance() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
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
  const overallPct = dash?.overall_attendance_pct != null ? Number(dash.overall_attendance_pct).toFixed(1) : '—';
  const safeCount = courses.filter(c => c.risk_band === 'Safe').length;
  const watchCount = courses.filter(c => c.risk_band === 'Watch').length;
  const atRiskCount = courses.filter(c => c.risk_band === 'At risk' || c.risk_band === 'Critical').length;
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
      label: 'Attended / Held',
      sortValue: (c) => c.attended ?? 0,
      render: (_, c) => (
        <div>
          <div>
            <strong>{c.attended ?? 0}</strong> of <strong>{c.held ?? 0}</strong> held
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {c.present_count ?? c.attended ?? 0} present
            {c.dl_counted > 0 && ` + ${c.dl_counted} DL`}
            {c.ml_counted > 0 && ` + ${c.ml_counted} ML`}
          </div>
        </div>
      ),
    },
    {
      key: 'buffer',
      label: 'Eligibility & Cushion',
      sortValue: (c) => c.buffer ?? -999,
      render: (_, c) => {
        if (c.insufficient_data) return <span style={{ color: 'var(--text-muted)' }}>Not enough data yet</span>;
        if (c.still_need > 0 && (c.buffer == null || c.buffer < 0)) {
          return (
            <div>
              <div style={{ fontWeight: 700, color: 'var(--crit-fg)' }}>Attend {c.still_need} classes</div>
              <div style={{ fontSize: 11, color: 'var(--crit-fg)' }}>Not recoverable by attendance alone</div>
            </div>
          );
        }
        return (
          <div>
            <div style={{ fontWeight: 600, color: 'var(--ink-900)' }}>
              {c.still_need > 0 ? `Attend ${c.still_need} to reach 75%` : '75% target met'}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {c.buffer > 0 ? `Your cushion: ${c.buffer} classes, kept in reserve for illness and emergencies` : 'No reserve cushion left'}
            </div>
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
          { label: 'Overall Attendance', value: `${overallPct}%`, color: Number(overallPct) >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)' },
          { label: 'Enrolled Subjects', value: courses.length },
          { label: 'On Track', value: safeCount, color: 'var(--ok-fg)' },
          { label: 'Watch / Needs Attention', value: watchCount + atRiskCount, color: atRiskCount > 0 ? 'var(--crit-fg)' : 'var(--watch-fg)' },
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
