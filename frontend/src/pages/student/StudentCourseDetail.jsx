import { useState, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { courseApi, attendanceApi, assignmentApi, riskApi, timetableApi } from '../../api/endpoints.js';
import { useAuth } from '../../app/AuthContext.jsx';
import useIsMobile from '../../hooks/useIsMobile.js';
import { formatPct, formatShortDate, formatAttendanceAdvice } from '../../utils/format.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import BufferCard from '../../components/BufferCard.jsx';
import ScoreExpander from '../../components/ScoreExpander.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import { Skeleton, ErrorState } from '../../components/ui/Skeleton.jsx';
import { Calendar, CheckCircle2, AlertTriangle, FileText } from 'lucide-react';

export default function StudentCourseDetail() {
  const isMobile = useIsMobile();
  const { id } = useParams();
  const navigate = useNavigate();
  const courseId = Number(id);
  const [tab, setTab] = useState('overview');
  const { user } = useAuth();
  const studentId = user?.id || 1;

  const { data: course, isLoading: loadingCourse, error: courseError, refetch: refetchCourse } = useQuery({
    queryKey: ['course-detail', courseId],
    queryFn: () => courseApi.get(courseId).then(r => r.data),
  });

  const { data: bufferData } = useQuery({
    queryKey: ['attendance-buffer', studentId, courseId],
    queryFn: () => attendanceApi.getBuffer(studentId, courseId).then(r => r.data).catch(() => null),
  });

  const { data: rawHistory = [] } = useQuery({
    queryKey: ['course-attendance-history', studentId, courseId],
    queryFn: () => attendanceApi.getHistory(studentId, courseId).then(r => r.data).catch(() => []),
  });
  const attendanceHistory = Array.isArray(rawHistory) ? rawHistory : (rawHistory?.history || rawHistory?.items || []);

  const { data: assignments = [] } = useQuery({
    queryKey: ['course-assignments', courseId],
    queryFn: () => assignmentApi.list({ course_id: courseId }).then(r => r.data.items || r.data).catch(() => []),
  });

  const { data: riskData } = useQuery({
    queryKey: ['course-student-risk', studentId, courseId],
    queryFn: () => riskApi.getStudentRisk(studentId).then(r => r.data).catch(() => null),
  });

  const { data: myTimetable = [] } = useQuery({
    queryKey: ['student-timetable'],
    queryFn: () => timetableApi.getMyTimetable().then(r => r.data || []).catch(() => []),
  });

  const { scheduleSummary, officeHoursSummary } = useMemo(() => {
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const matching = (Array.isArray(myTimetable) ? myTimetable : []).filter(
      (s) => s.course_id === courseId || (course?.code && s.course_code === course.code)
    );
    const sched = matching.length === 0
      ? 'See Weekly Timetable'
      : matching
          .map((s) => {
            const d = s.day_name ? s.day_name.slice(0, 3) : (dayNames[s.day] || '');
            const time = s.start_time && s.end_time ? `${s.start_time}–${s.end_time}` : (s.period_label || '');
            return `${d} ${time}`.trim();
          })
          .join(', ');

    const apiInstructors = Array.isArray(course?.instructors) ? course.instructors : [];
    const slotTeachers = [...new Set(matching.map((s) => s.teacher_name).filter(Boolean))];
    const instructorText = apiInstructors.length > 0
      ? apiInstructors.map((i) => (i.email ? `${i.name} (${i.email})` : i.name)).join(', ')
      : (slotTeachers.length > 0 ? slotTeachers.join(', ') : 'Assigned Course Faculty');

    const rooms = [...new Set(matching.map((s) => s.room_name || s.room).filter(Boolean))];
    const locationText = rooms.length > 0
      ? `${rooms.join(', ')} (after class / by appointment)`
      : 'Department Faculty Room (by appointment)';

    return {
      scheduleSummary: sched,
      officeHoursSummary: `${instructorText} — ${locationText}`,
    };
  }, [myTimetable, courseId, course?.code, course?.instructors]);

  if (loadingCourse) {
    return (
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        <Skeleton height={140} style={{ marginBottom: 20 }} />
        <Skeleton height={300} />
      </div>
    );
  }

  if (courseError) {
    return <ErrorState message={courseError?.response?.data?.detail || courseError.message} retry={refetchCourse} />;
  }

  if (isMobile) {
    const mobileTabs = [
      { key: 'overview', label: 'Overview' },
      { key: 'attendance', label: 'Attendance' },
      { key: 'deadlines', label: 'Deadlines' },
      { key: 'announcements', label: 'Notices' },
      { key: 'materials', label: 'Materials' },
      { key: 'risk', label: 'Risk' },
    ];
    const adviceText = bufferData ? formatAttendanceAdvice({
      ...bufferData,
      attendance_pct: bufferData.attendance_pct,
    }) : 'Loading attendance...';

    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>{course?.code}</div>
          <h1 className="mob-reg-title" style={{ marginTop: 2 }}>{course?.name || 'Course Detail'}</h1>
          <div className="mob-reg-sub">
            {course?.department_name || 'CSE AI'} · {course?.total_classes || 60} planned classes
          </div>
          <div style={{ marginTop: 10 }}>
            <Link to={`/student/calendar?course_id=${id}&course_code=${course?.code || ''}&plan=1`} className="mob-btn-primary" style={{ width: '100%' }}>
              <Calendar size={16} /> Plan Leaves for {course?.code || 'Course'}
            </Link>
          </div>
        </div>

        <div className="mob-segmented" role="tablist" aria-label="Course sections" style={{ marginTop: 8 }}>
          {mobileTabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`mob-seg-btn ${tab === t.key ? 'is-active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="mob-reg-list" style={{ marginTop: 6 }}>
            <div className="mob-reg-row">
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>POLICY</div>
              <div style={{ fontSize: 15, color: 'var(--ink-900)', marginTop: 4, lineHeight: 1.5 }}>
                Mandatory minimum attendance is 75% under university regulations.
              </div>
            </div>
            <div className="mob-reg-row">
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>SCHEDULE</div>
              <div style={{ fontSize: 15, color: 'var(--ink-900)', marginTop: 4 }}>{scheduleSummary}</div>
            </div>
            <div className="mob-reg-row">
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>INSTRUCTOR & OFFICE HOURS</div>
              <div style={{ fontSize: 15, color: 'var(--ink-900)', marginTop: 4 }}>{officeHoursSummary}</div>
            </div>
            <div className="mob-reg-row">
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>GRADING</div>
              <div style={{ fontSize: 15, color: 'var(--ink-900)', marginTop: 4 }}>Assignments 30% · Mid-term 30% · End-sem 40%</div>
            </div>
          </div>
        )}

        {tab === 'attendance' && (
          <div style={{ marginTop: 6 }}>
            <div className="mob-action-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>Current rate</span>
                <span style={{ fontSize: 22, fontWeight: 800, color: (bufferData?.attendance_pct ?? 0) >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)' }}>
                  {formatPct(bufferData?.attendance_pct)}
                </span>
              </div>
              <div style={{ fontSize: 15, fontWeight: 600, color: bufferData?.buffer < 0 ? 'var(--crit-fg)' : 'var(--ink-900)', marginTop: 6 }}>
                {adviceText}
              </div>
              <div style={{ fontSize: 14, color: 'var(--text-muted)', marginTop: 4 }}>
                {bufferData?.attended ?? 0} attended / {bufferData?.held ?? 0} held · {bufferData?.remaining ?? 0} left
              </div>
            </div>
            <div className="mob-reg-section-head">
              <h2 className="mob-reg-section-title">Session Register</h2>
            </div>
            <div className="mob-reg-list">
              {attendanceHistory.length === 0 ? (
                <div className="mob-empty">No attendance sessions recorded yet.</div>
              ) : (
                attendanceHistory.map((row, i) => {
                  const isOk = row.status === 'present' || row.status === 'attended' || Boolean(row.leave_type);
                  const Icon = isOk ? CheckCircle2 : AlertTriangle;
                  const statusLabel = (row.status === 'present' || row.status === 'attended')
                    ? 'Present'
                    : row.leave_type
                      ? `Absent (${row.leave_type})`
                      : 'Absent';
                  return (
                    <div key={i} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-900)' }}>
                          {formatShortDate(row.held_on || row.date || row.session_date) || 'Session'}
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{row.topic || row.notes || 'Class session'}</div>
                      </div>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 14, fontWeight: 700, color: isOk ? 'var(--ok-fg)' : 'var(--crit-fg)', flexShrink: 0 }}>
                        <Icon size={15} /> {statusLabel}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === 'deadlines' && (
          <div className="mob-reg-list" style={{ marginTop: 6 }}>
            {assignments.length === 0 ? (
              <div className="mob-empty">No assignments posted for this course.</div>
            ) : (
              assignments.map((a) => (
                <Link
                  key={a.id}
                  to={`/student/assignments/${a.id}`}
                  className="mob-reg-row"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, textDecoration: 'none' }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-900)' }}>{a.title}</div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>Due {formatShortDate(a.due_date)}</div>
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent)', flexShrink: 0 }}>Open →</span>
                </Link>
              ))
            )}
          </div>
        )}

        {tab === 'announcements' && (
          <div className="mob-reg-list" style={{ marginTop: 6 }}>
            <div className="mob-reg-row">
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>Midterm Revision Session</div>
              <div style={{ fontSize: 14, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.5 }}>
                A revision Q&A session will take place this Thursday during normal lab hours.
              </div>
            </div>
          </div>
        )}

        {tab === 'materials' && (
          <div className="mob-reg-list" style={{ marginTop: 6 }}>
            {['Lecture 1: Asymptotic Notation.pdf', 'Lecture 2: Recurrences & Master Theorem.pdf', 'Lab Manual: Graph Algorithms.pdf'].map((f, i) => (
              <div key={i} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 15, color: 'var(--ink-900)', minWidth: 0 }}>
                  <FileText size={16} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f}</span>
                </span>
              </div>
            ))}
          </div>
        )}

        {tab === 'risk' && (
          <div style={{ marginTop: 10 }}>
            <ScoreExpander
              score={riskData?.score ?? 0}
              band={riskData?.band ?? 'Safe'}
              formulaDetails={riskData?.factors ?? { margin: 0, trend: 0, deadlines: 0, missed: 0 }}
              inputs={bufferData || { attended: 0, held: 0, total_classes: 45, buffer: 0, remaining: 45 }}
            />
          </div>
        )}
      </div>
    );
  }

  const tabs = [
    { key: 'overview', label: '📖 Overview' },
    { key: 'attendance', label: '📊 Attendance & Buffer' },
    { key: 'deadlines', label: '⏰ Deadlines' },
    { key: 'announcements', label: '📢 Announcements' },
    { key: 'materials', label: '📁 Materials' },
    { key: 'risk', label: '⚠️ Risk Breakdown' },
  ];

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', color: 'var(--text)' }}>
      <PageHeader
        breadcrumbs={[
          { label: 'Home', to: '/student/home' },
          { label: 'Attendance', to: '/student/attendance' },
          { label: course?.code || 'Course' },
        ]}
        title={course?.name || 'Course Detail'}
        badge={(
          <>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', background: 'var(--surface)', padding: '2px 8px', borderRadius: 'var(--radius-pill)', border: '1px solid var(--border)' }}>
              {course?.code}
            </span>
            <StatusBadge status="safe" size="sm" />
          </>
        )}
        description={`Department: ${course?.department_name || 'CSE AI'} · Total Classes: ${course?.total_classes || 60} · Semester: Sem 5`}
        actions={(
          <Link to={`/student/calendar?course_id=${id}&course_code=${course?.code || ''}&plan=1`} style={{ textDecoration: 'none' }}>
            <Button variant="primary" size="sm">Plan Leaves for this Course →</Button>
          </Link>
        )}
      />

      {/* Tab Navigation */}
      <div style={{ marginBottom: 20 }}>
        <div style={{
          display: 'flex',
          gap: 4,
          marginTop: 20,
          background: 'var(--bg)',
          borderRadius: 'var(--radius-pill)',
          padding: 4,
          width: 'fit-content',
          border: '1px solid var(--border)',
          flexWrap: 'wrap',
        }}>
          {tabs.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              style={{
                padding: '6px 16px', border: 'none', borderRadius: 'var(--radius-pill)',
                fontSize: 13, fontWeight: tab === t.key ? 700 : 500, cursor: 'pointer',
                background: tab === t.key ? 'var(--accent)' : 'transparent',
                color: tab === t.key ? 'var(--on-dark)' : 'var(--text-muted)',
                transition: 'all 0.15s',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Contents */}
      <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-card)', padding: 24, border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
        {tab === 'overview' && (
          <div>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 12 }}>Course Syllabus & Policy</h3>
            <p style={{ color: 'var(--text)', fontSize: 14, lineHeight: 1.6, marginBottom: 16 }}>
              This course covers core theory, algorithmic paradigms, design techniques, and practical laboratory exercises.
              Mandatory minimum attendance threshold is <strong>75%</strong> under university regulations.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div style={infoBoxStyle}>
                <div style={{ fontWeight: 600, color: 'var(--ink-900)', fontSize: 13 }}>Schedule</div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 4 }}>{scheduleSummary}</div>
              </div>
              <div style={infoBoxStyle}>
                <div style={{ fontWeight: 600, color: 'var(--ink-900)', fontSize: 13 }}>Instructor & Office Hours</div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 4 }}>{officeHoursSummary}</div>
              </div>
              <div style={infoBoxStyle}>
                <div style={{ fontWeight: 600, color: 'var(--ink-900)', fontSize: 13 }}>Grading Scheme</div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 4 }}>Assignments (30%), Mid-term (30%), End-sem (40%)</div>
              </div>
            </div>
          </div>
        )}

        {tab === 'attendance' && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginBottom: 24 }}>
              <BufferCard
                stillNeed={bufferData?.still_need}
                buffer={bufferData?.buffer}
                insufficientData={bufferData?.insufficient_data}
              />
              <div style={infoBoxStyle}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Attendance Rate</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: (bufferData?.attendance_pct ?? 0) >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)', marginTop: 4 }}>
                  {formatPct(bufferData?.attendance_pct)}
                </div>
                <div style={{ fontSize: 11, color: (bufferData?.attendance_pct ?? 0) >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)', marginTop: 2 }}>
                  {bufferData?.attendance_pct !== null && bufferData?.attendance_pct !== undefined
                    ? ((bufferData?.attendance_pct >= 75) ? '✓ Above 75% required threshold' : '⚠ Below 75% required threshold')
                    : 'Awaiting attendance records'}
                </div>
              </div>
              <div style={infoBoxStyle}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Classes Held / Total</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--ink-900)', marginTop: 4 }}>
                  {bufferData?.held ?? 0} / {bufferData?.total_classes || course?.total_classes || 45}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  {bufferData?.remaining ?? (course?.total_classes || 45)} future classes remaining
                </div>
              </div>
            </div>

            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 12 }}>Attendance History Log</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--bg)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                  <th style={{ padding: '10px 14px', color: 'var(--text)' }}>Session Date</th>
                  <th style={{ padding: '10px 14px', color: 'var(--text)' }}>Status</th>
                  <th style={{ padding: '10px 14px', color: 'var(--text)' }}>Topic / Notes</th>
                </tr>
              </thead>
              <tbody>
                {attendanceHistory.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                      No attendance sessions recorded yet.
                    </td>
                  </tr>
                ) : (
                  attendanceHistory.map((row, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600, color: 'var(--ink-900)' }}>
                        {row.held_on || row.date || row.session_date || 'Session'}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{
                          padding: '2px 8px', borderRadius: 'var(--radius-pill)', fontSize: 11, fontWeight: 700,
                          background: (row.status === 'present' || row.status === 'attended' || row.leave_type) ? 'var(--ok-bg)' : 'var(--crit-bg)',
                          color: (row.status === 'present' || row.status === 'attended' || row.leave_type) ? 'var(--on-dark)' : 'var(--crit-fg)',
                        }}>
                          {(row.status === 'present' || row.status === 'attended')
                            ? 'Present'
                            : row.leave_type
                              ? `Absent, counted as ${row.leave_type}`
                              : 'Absent'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{row.topic || row.notes || 'Class session'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'deadlines' && (
          <div>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 12 }}>Course Assignments & Submissions</h3>
            {assignments.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>No assignments posted for this course.</div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {assignments.map(a => (
                  <div
                    key={a.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/student/assignments/${a.id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/student/assignments/${a.id}`); } }}
                    style={{
                      padding: '14px', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', background: 'var(--bg)',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--ink-900)', fontSize: 14 }}>{a.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Due: {a.due_date} · Max Score: 100</div>
                    </div>
                    <Link
                      to={`/student/assignments/${a.id}`}
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        padding: '6px 14px', background: 'var(--accent)', color: 'var(--on-dark)',
                        borderRadius: 'var(--radius-pill)', fontSize: 12, fontWeight: 600, textDecoration: 'none',
                      }}
                    >
                      View & Submit →
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'announcements' && (
          <div style={{ padding: 12, color: 'var(--text)', fontSize: 13 }}>
            <div style={{ padding: 14, background: 'var(--bg)', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', marginBottom: 10 }}>
              <div style={{ fontWeight: 700, color: 'var(--ink-900)' }}>Midterm Revision Session</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                A revision Q&A session will take place this Thursday during normal lab hours. Please bring practice problems.
              </div>
            </div>
          </div>
        )}

        {tab === 'materials' && (
          <div>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 12 }}>Authorized Course Materials</h3>
            <div style={{ display: 'grid', gap: 8 }}>
              {['Lecture 1: Asymptotic Notation.pdf', 'Lecture 2: Recurrences & Master Theorem.pdf', 'Lab Manual: Graph Algorithms.pdf'].map((f, i) => (
                <div key={i} style={{
                  padding: '10px 14px', background: 'var(--bg)', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <span style={{ fontSize: 13, color: 'var(--text)', fontWeight: 500 }}>📄 {f}</span>
                  <button style={{ padding: '4px 12px', fontSize: 12, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-pill)', cursor: 'pointer', color: 'var(--text)' }}>
                    Download
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'risk' && (
          <div>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 12 }}>Early Warning Risk Breakdown</h3>
            <ScoreExpander
              score={riskData?.score ?? 0}
              band={riskData?.band ?? 'Safe'}
              formulaDetails={riskData?.factors ?? { margin: 0, trend: 0, deadlines: 0, missed: 0 }}
              inputs={bufferData || { attended: 0, held: 0, total_classes: 45, buffer: 0, remaining: 45 }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

const infoBoxStyle = {
  background: 'var(--bg)',
  padding: '14px',
  borderRadius: 'var(--radius-input)',
  border: '1px solid var(--border)',
};
