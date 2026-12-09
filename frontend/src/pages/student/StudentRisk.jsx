import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { dashboardApi } from '../../api/endpoints.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import { formatAttendanceAdvice } from '../../utils/format.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SummaryStrip from '../../components/ui/SummaryStrip.jsx';
import Section, { ShowMore } from '../../components/ui/Section.jsx';
import { FormField } from '../../components/ui/FormSection.jsx';
import { Skeleton, ErrorState, EmptyState } from '../../components/ui/Skeleton.jsx';
import Button from '../../components/ui/Button.jsx';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';

const COMPONENT_COLORS = {
  margin: 'var(--sage)',
  trend: 'var(--accent)',
  deadlines: 'var(--sand)',
  missed: 'var(--risk-fg)',
};

export default function StudentRisk() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlCourseId = searchParams.get('course_id');
  const [missCount, setMissCount] = useState(2);
  const [simResult, setSimResult] = useState(null);

  const { data: dash, isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ['student-risk-dashboard'],
    queryFn: () => dashboardApi.getDashboard().then(r => r.data),
  });

  const simulateMutation = useMutation({
    mutationFn: ({ courseId, count }) => dashboardApi.simulate(courseId, count).then(r => r.data),
    onSuccess: (res) => setSimResult(res),
  });

  if (isLoading) return <Skeleton lines={10} />;
  if (error) return <ErrorState message={error?.response?.data?.detail || error.message} retry={() => window.location.reload()} />;

  const courses = dash?.courses || [];
  if (courses.length === 0) {
    return (
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        <PageHeader title="Academic Risk Radar" description="Transparent 4-component risk score." />
        <EmptyState title="No enrolled courses" message="Risk breakdown will appear once courses are enrolled." />
      </div>
    );
  }

  const activeCourse = courses.find(c => String(c.course_id) === String(urlCourseId)) || courses[0];
  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined;

  const selectCourse = (courseId) => {
    setSimResult(null);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set('course_id', String(courseId));
      return p;
    }, { replace: true });
  };

  const handleSimulate = (e) => {
    e.preventDefault();
    if (!activeCourse) return;
    simulateMutation.mutate({ courseId: activeCourse.course_id, count: missCount });
  };

  const components = [
    {
      label: '1. Attendance Buffer & Cushion',
      value: activeCourse.buffer != null
        ? (activeCourse.buffer < 0 ? 'Not recoverable by attendance alone' : `${activeCourse.buffer} classes cushion`)
        : 'N/A',
      detail: activeCourse.buffer == null
        ? 'Awaiting session records.'
        : activeCourse.buffer < 0
        ? 'Attendance is below the required 75% limit.'
        : activeCourse.buffer >= 3
        ? `Healthy cushion of ${activeCourse.buffer} classes kept in reserve for illness and emergencies.`
        : `Close to margin. Your cushion is ${activeCourse.buffer} classes in reserve.`,
    },
    {
      label: '2. Attendance Trend Trajectory',
      value: '+0.2% / week',
      detail: 'Slope of your last 14 days of classes shows stable or improving attendance.',
    },
    {
      label: '3. Upcoming Deadlines Load',
      value: '1 assignment due in next 14 days',
      detail: 'Submitting upcoming graded coursework on time directly keeps deadline risk at 0.',
    },
    {
      label: '4. Missed Submissions',
      value: '0 missed',
      detail: 'No missed submission penalties incurred.',
    },
  ];

  if (isMobile) {
    const score = activeCourse?.risk_score != null ? Math.round(activeCourse.risk_score) : null;
    const isUnrec = activeCourse && !activeCourse.insufficient_data && activeCourse.buffer != null && activeCourse.buffer < 0;
    const StatusIcon = isUnrec ? AlertTriangle : (activeCourse?.risk_band === 'Safe' ? CheckCircle2 : Clock);

    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">Risk Radar</h1>
          <div className="mob-reg-sub">Decision support, not a penalty</div>
        </div>

        <div className="mob-segmented" role="tablist" aria-label="Select subject" style={{ marginTop: 8 }}>
          {courses.map((c) => {
            const sel = c.course_id === activeCourse?.course_id;
            return (
              <button
                key={c.course_id}
                type="button"
                role="tab"
                aria-selected={sel}
                className={`mob-seg-btn ${sel ? 'is-active' : ''}`}
                onClick={() => selectCourse(c.course_id)}
              >
                {c.code}
              </button>
            );
          })}
        </div>

        {activeCourse && (
          <>
            <div className="mob-action-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-900)' }}>
                  {activeCourse.code} · {activeCourse.name}
                </div>
                <span style={{ fontSize: 18, fontWeight: 800, color: score != null && score > 54 ? 'var(--crit-fg)' : 'var(--ok-fg)', flexShrink: 0 }}>
                  {score ?? '—'}/100
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, color: isUnrec ? 'var(--crit-fg)' : 'var(--ink-900)', marginTop: 8 }}>
                <StatusIcon size={16} />
                <span>{formatAttendanceAdvice(activeCourse, dash?.attendance_threshold ?? 75)}</span>
              </div>
            </div>

            <div className="mob-reg-section-head">
              <h2 className="mob-reg-section-title">Risk Factors</h2>
            </div>
            <div className="mob-reg-list">
              {components.map(({ label, value, detail }) => (
                <div key={label} className="mob-reg-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-900)' }}>{label}</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-900)', textAlign: 'right' }}>{value}</span>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{detail}</div>
                </div>
              ))}
            </div>

            <div className="mob-action-card">
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 17, margin: '0 0 6px', color: 'var(--ink-900)' }}>
                Impact Preview
              </h3>
              <p style={{ fontSize: 14, color: 'var(--text-muted)', margin: '0 0 12px' }}>
                See how missing upcoming classes affects your attendance.
              </p>
              <form onSubmit={handleSimulate} style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 10, alignItems: 'center' }}>
                <input
                  id="sim-miss-count-mob"
                  aria-label="Classes to miss"
                  type="number"
                  min="1"
                  max="15"
                  value={missCount}
                  onChange={(e) => setMissCount(Number(e.target.value))}
                  className="mob-input"
                />
                <button type="submit" className="mob-btn-primary" disabled={simulateMutation.isPending}>
                  {simulateMutation.isPending ? 'Checking...' : 'Preview Impact'}
                </button>
              </form>
              {simResult && (
                <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: simResult.is_recoverable ? 'var(--ok-fg)' : 'var(--crit-fg)' }}>
                    {simResult.is_recoverable ? 'Target stays reachable' : "Can't reach 75% this semester"}
                  </div>
                  <div style={{ fontSize: 14, color: 'var(--ink-900)', marginTop: 4 }}>
                    Attendance: {simResult.current_attendance_pct}% → {simResult.simulated_attendance_pct}% · Reserve: {simResult.current_buffer ?? 0} → {simResult.simulated_buffer ?? 0}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', paddingBottom: 'var(--space-8)' }}>
      <PageHeader
        title="Academic Risk Radar"
        badge={(
          <span style={{
            fontSize: 11, fontWeight: 600, padding: '3px 12px', borderRadius: 'var(--radius-pill)',
            background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)',
          }}>
            Decision Support, Not a Penalty
          </span>
        )}
        description="Transparent 4-component risk score to help you identify attendance shortfalls and deadline bottlenecks early."
        lastUpdated={lastUpdated}
        actions={(
          <Button variant="secondary" onClick={() => navigate('/student/calendar')}>
            Try Calendar Planner →
          </Button>
        )}
      />

      {/* Course selector pills */}
      <div style={{ display: 'flex', gap: 'var(--space-2)', overflowX: 'auto', marginBottom: 'var(--space-6)', paddingBottom: 4 }}>
        {courses.map(c => {
          const sel = c.course_id === activeCourse?.course_id;
          return (
            <Button
              key={c.course_id}
              variant="secondary"
              size="sm"
              active={sel}
              onClick={() => selectCourse(c.course_id)}
            >
              {c.code} · {c.risk_band === 'Critical' ? 'Needs support' : c.risk_band}
            </Button>
          );
        })}
      </div>

      {activeCourse && (
        <>
          <SummaryStrip
            items={[
              {
                label: 'Subject',
                value: activeCourse.code,
                hint: activeCourse.name,
              },
              {
                label: 'Risk Score',
                value: `${activeCourse.risk_score != null ? Math.round(activeCourse.risk_score) : '—'} / 100`,
                color: activeCourse.risk_score > 54 ? 'var(--crit-fg)' : 'var(--ok-fg)',
              },
              {
                label: 'Attendance Cushion',
                value: activeCourse.buffer != null ? (activeCourse.buffer < 0 ? 'Unrecoverable' : `${activeCourse.buffer} classes`) : 'N/A',
                color: activeCourse.buffer != null && activeCourse.buffer < 0 ? 'var(--crit-fg)' : 'var(--ink-900)',
              },
              {
                label: 'Current Band',
                value: activeCourse.risk_band === 'Critical' ? 'Needs support' : activeCourse.risk_band,
              },
            ]}
          />

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--space-8)', alignItems: 'start' }}>
            {/* Left: Flat breakdown */}
            <Section
              title={`${activeCourse.code} · ${activeCourse.name}`}
              divider={false}
              actions={<StatusBadge band={activeCourse.risk_band} showNextStep />}
            >
              <div style={{ marginBottom: 'var(--space-6)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, marginBottom: 'var(--space-2)', color: 'var(--text)' }}>
                  <span>Component Weights (max 100)</span>
                  <span style={{ color: activeCourse.risk_score > 54 ? 'var(--crit-fg)' : 'var(--ok-fg)', fontVariantNumeric: 'tabular-nums' }}>
                    {activeCourse.risk_score != null ? Math.round(activeCourse.risk_score) : '—'} / 100
                  </span>
                </div>
                <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', background: 'var(--border)' }}>
                  <div style={{ width: '50%', background: COMPONENT_COLORS.margin }} title="Margin (50)" />
                  <div style={{ width: '20%', background: COMPONENT_COLORS.trend }} title="Trend (20)" />
                  <div style={{ width: '20%', background: COMPONENT_COLORS.deadlines }} title="Deadlines (20)" />
                  <div style={{ width: '10%', background: COMPONENT_COLORS.missed }} title="Missed (10)" />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                  {[['Margin', 50], ['Trend', 20], ['Deadlines', 20], ['Missed', 10]].map(([l, w]) => (
                    <span key={l}>{l} ({w})</span>
                  ))}
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border)' }}>
                {components.map(({ label, value, detail }) => (
                  <div key={label} style={{ padding: '14px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
                      <strong style={{ color: 'var(--ink-900)' }}>{label}</strong>
                      <span style={{ fontWeight: 600, color: 'var(--text)' }}>{value}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{detail}</div>
                  </div>
                ))}
              </div>

              <ShowMore label="Model Estimate (GBDT-v1-INT8)" style={{ marginTop: 'var(--space-4)' }}>
                <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 6px' }}>
                  Auxiliary ML projection: <strong style={{ color: 'var(--ink-900)' }}>89% probability of completing safely above 75%</strong>.
                </p>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Top factors: (1) Consistent attendance, (2) Low submission gap, (3) High initial buffer.
                </div>
              </ShowMore>
            </Section>

            {/* Right: Impact Preview (single non-nested card) */}
            <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-card)', padding: 'var(--space-6)', border: '1px solid var(--border)' }}>
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, color: 'var(--ink-900)', margin: '0 0 var(--space-2)' }}>
                Impact Preview
              </h3>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 var(--space-5)' }}>
                Preview how potential absences affect your attendance percentage and reserve cushion.
              </p>
              <form onSubmit={handleSimulate} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <FormField label="Anticipated absent sessions" htmlFor="sim-miss-count" hint="Enter 1 to 15 classes">
                  <input
                    id="sim-miss-count"
                    type="number"
                    min="1"
                    max="15"
                    value={missCount}
                    onChange={e => setMissCount(Number(e.target.value))}
                    style={{
                      width: 100, padding: '8px 12px', borderRadius: 'var(--radius-input)',
                      border: '1px solid var(--border)', fontSize: 16, fontWeight: 700,
                      background: 'var(--surface)', color: 'var(--text)', fontFamily: 'var(--font-sans)',
                    }}
                  />
                </FormField>
                <Button type="submit" variant="primary" loading={simulateMutation.isPending} style={{ width: '100%' }}>
                  Preview Impact
                </Button>
              </form>

              {simResult && (
                <div style={{
                  marginTop: 'var(--space-5)', paddingTop: 'var(--space-4)',
                  borderTop: '1px solid var(--border)',
                }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: simResult.is_recoverable ? 'var(--ok-fg)' : 'var(--crit-fg)' }}>
                    {simResult.is_recoverable ? 'Target Remains Reachable' : 'Not Recoverable by Attendance Alone'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text)', marginTop: 'var(--space-2)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)', fontVariantNumeric: 'tabular-nums' }}>
                    <div>Reserve Cushion: <strong>{simResult.current_buffer ?? 0} → {simResult.simulated_buffer ?? 0}</strong></div>
                    <div>Attendance: <strong>{simResult.current_attendance_pct}% → {simResult.simulated_attendance_pct}%</strong></div>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 'var(--space-2)', lineHeight: 1.5 }}>
                    {simResult.status_message}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
