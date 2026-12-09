import { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { dashboardApi, timetableApi, facultyApi } from '../../api/endpoints.js';
import { useAuth } from '../../app/AuthContext.jsx';
import useIsMobile from '../../hooks/useIsMobile.js';
import { formatPct } from '../../utils/format.js';
import Button from '../../components/ui/Button.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SummaryStrip from '../../components/ui/SummaryStrip.jsx';
import Section from '../../components/ui/Section.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import FollowUpsPanel from '../../components/FollowUpsPanel.jsx';
import NeedsAttentionPanel from '../../components/NeedsAttentionPanel.jsx';
import {
  Users, BookOpen, Search, Calendar,
  AlertTriangle, ArrowUpRight, Megaphone,
  Upload, School, CheckCircle2, Eye, Filter
} from 'lucide-react';

const C = {
  card: {
    background: 'var(--surface)',
    borderRadius: 'var(--radius-card)',
    padding: 'var(--space-6)',
    border: '1px solid var(--border)',
    boxShadow: 'var(--shadow-card)',
  },
};

export default function FacultyHome({ defaultTab }) {
  const isMobile = useIsMobile();
  const { user, permissions } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const duties = permissions?.duties || ['instructor'];
  const isMentor = duties.includes('mentor');
  const isCoordinator = duties.includes('course_coordinator');

  // URL-driven tabs: ?tab=overview or ?tab=assigned-students
  const urlTab = searchParams.get('tab');
  const [activeMainTab, setActiveMainTab] = useState(
    urlTab || defaultTab || 'overview'
  );

  // Sub-tab for course/class inside Assigned Students: 'all' or course_id
  const urlCourse = searchParams.get('course');
  const [selectedCourseId, setSelectedCourseId] = useState(urlCourse || 'all');

  // Search & Status filters for students
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    if (urlTab) {
      setActiveMainTab(urlTab);
    } else if (defaultTab) {
      setActiveMainTab(defaultTab);
    }
  }, [urlTab, defaultTab]);

  useEffect(() => {
    if (urlCourse) {
      setSelectedCourseId(urlCourse);
    }
  }, [urlCourse]);

  const handleMainTabChange = (tabKey) => {
    setActiveMainTab(tabKey);
    setSearchParams(prev => {
      const p = new URLSearchParams(prev);
      p.set('tab', tabKey);
      return p;
    }, { replace: true });
  };

  const handleCourseTabChange = (cId) => {
    const val = String(cId);
    setSelectedCourseId(val);
    setSearchParams(prev => {
      const p = new URLSearchParams(prev);
      if (val === 'all') {
        p.delete('course');
      } else {
        p.set('course', val);
      }
      return p;
    }, { replace: true });
  };

  // Queries
  const { data: dash, isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ['faculty-teaching-dashboard'],
    queryFn: () => dashboardApi.getDashboard().then(r => r.data),
  });
  const { data: timetable = [] } = useQuery({
    queryKey: ['faculty-timetable'],
    queryFn: () => timetableApi.getMyTimetable().then(r => r.data),
  });
  const { data: mentees = [] } = useQuery({
    queryKey: ['faculty-mentees-summary'],
    queryFn: () => facultyApi.getMentees().then(r => r.data.items || r.data).catch(() => []),
    enabled: isMentor,
  });

  // Safe memos unconditional call
  const courses = useMemo(() => dash?.courses || [], [dash]);
  const timetableList = useMemo(() => (Array.isArray(timetable) ? timetable : []), [timetable]);
  const todayDayName = useMemo(
    () => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()],
    []
  );
  const todaySessions = useMemo(
    () => timetableList.filter(s => s.day_name === todayDayName || s.day === (new Date().getDay() - 1)),
    [timetableList, todayDayName]
  );

  // Deduplicated assigned students across all courses
  const allAssignedStudents = useMemo(() => {
    const studentMap = new Map();
    courses.forEach(c => {
      const courseShort = c.short_name || c.code;
      (c.enrolled_students || []).forEach(st => {
        if (!studentMap.has(st.id)) {
          studentMap.set(st.id, {
            ...st,
            course_id: c.course_id,
            course_code: c.code,
            course_name: c.name,
            course_short_name: c.short_name,
            course_display: `${courseShort} — ${c.name}`,
            coursesList: [{ id: c.course_id, code: c.code, short_name: c.short_name, name: c.name }],
            totalAttended: st.attended || 0,
            totalHeld: st.held || 0,
          });
        } else {
          const existing = studentMap.get(st.id);
          existing.coursesList.push({ id: c.course_id, code: c.code, short_name: c.short_name, name: c.name });
          existing.totalAttended += (st.attended || 0);
          existing.totalHeld += (st.held || 0);
          const combinedPct = existing.totalHeld > 0 ? (existing.totalAttended / existing.totalHeld) * 100 : 100.0;
          existing.attendance_pct = Math.round(combinedPct * 10) / 10;
          existing.attended = existing.totalAttended;
          existing.held = existing.totalHeld;
          existing.band = existing.attendance_pct >= 75 ? 'Safe' : (existing.attendance_pct >= 65 ? 'Watch' : 'At risk');
        }
      });
    });
    return Array.from(studentMap.values());
  }, [courses]);

  // Unique total student count across all courses
  const uniqueStudentsCount = useMemo(() => {
    const ids = new Set();
    courses.forEach(c => {
      (c.enrolled_students || []).forEach(st => ids.add(st.id));
    });
    return ids.size;
  }, [courses]);

  // Active course object when a specific course tab is selected
  const activeCourse = useMemo(() => {
    if (selectedCourseId === 'all') return null;
    return courses.find(c => String(c.course_id) === String(selectedCourseId)) || null;
  }, [courses, selectedCourseId]);

  // Filtered students for the Assigned Students table
  const displayedStudents = useMemo(() => {
    let baseList = [];
    if (selectedCourseId === 'all') {
      baseList = allAssignedStudents;
    } else if (activeCourse) {
      baseList = (activeCourse.enrolled_students || []).map(st => ({
        ...st,
        course_id: activeCourse.course_id,
        course_code: activeCourse.code,
        course_name: activeCourse.name,
        course_short_name: activeCourse.short_name,
        course_display: `${activeCourse.short_name || activeCourse.code} — ${activeCourse.name}`,
      }));
    }

    return baseList.filter(st => {
      // Search query filter (name, roll_no, email)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = (st.name || '').toLowerCase().includes(q);
        const matchesRoll = (st.roll_no || '').toLowerCase().includes(q);
        const matchesEmail = (st.email || '').toLowerCase().includes(q);
        const matchesBatch = (st.batch || '').toLowerCase().includes(q);
        if (!matchesName && !matchesRoll && !matchesEmail && !matchesBatch) return false;
      }

      // Status filter
      if (statusFilter !== 'all') {
        const band = (st.band || '').toLowerCase();
        if (statusFilter === 'safe' && band !== 'safe') return false;
        if (statusFilter === 'watch' && band !== 'watch') return false;
        if (statusFilter === 'risk' && band !== 'at risk' && band !== 'at_risk' && band !== 'critical') return false;
      }

      return true;
    });
  }, [allAssignedStudents, activeCourse, selectedCourseId, searchQuery, statusFilter]);

  // Stats for the active course or all courses
  const stats = useMemo(() => {
    const list = selectedCourseId === 'all'
      ? allAssignedStudents
      : (activeCourse?.enrolled_students || []);

    const total = list.length;
    const safe = list.filter(s => (s.band || '').toLowerCase() === 'safe').length;
    const watch = list.filter(s => (s.band || '').toLowerCase() === 'watch').length;
    const risk = list.filter(s => {
      const b = (s.band || '').toLowerCase();
      return b === 'at risk' || b === 'at_risk' || b === 'critical';
    }).length;

    return { total, safe, watch, risk };
  }, [allAssignedStudents, activeCourse, selectedCourseId]);

  if (isLoading) return <Skeleton lines={8} />;

  if (error) {
    if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">{user?.name || 'Faculty Home'}</h1>
          <div className="mob-reg-sub">
            {courses.length} courses · {uniqueStudentsCount} students{isMentor ? ` · ${mentees.length} mentees` : ''}
          </div>
        </div>

        <div className="mob-segmented" role="tablist" aria-label="Faculty sections" style={{ marginTop: 8 }}>
          <button
            type="button"
            role="tab"
            aria-selected={activeMainTab === 'overview'}
            className={`mob-seg-btn ${activeMainTab === 'overview' ? 'is-active' : ''}`}
            onClick={() => handleMainTabChange('overview')}
          >
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMainTab === 'assigned-students'}
            className={`mob-seg-btn ${activeMainTab === 'assigned-students' ? 'is-active' : ''}`}
            onClick={() => handleMainTabChange('assigned-students')}
          >
            Students ({uniqueStudentsCount})
          </button>
        </div>

        {activeMainTab === 'overview' ? (
          <>
            <div className="mob-action-card" style={{ display: 'grid', gap: 8 }}>
              <button
                type="button"
                className="mob-btn-primary"
                style={{ width: '100%' }}
                onClick={() => navigate('/faculty/attendance')}
              >
                <CheckCircle2 size={16} /> Mark Attendance
              </button>
              <div style={{ display: 'grid', gridTemplateColumns: isMentor ? '1fr 1fr' : '1fr', gap: 8 }}>
                {isMentor && (
                  <button type="button" className="mob-btn-secondary" onClick={() => navigate('/faculty/leave-inbox')}>
                    Leave Inbox
                  </button>
                )}
                <button type="button" className="mob-btn-secondary" onClick={() => navigate('/faculty/notices/compose')}>
                  <Megaphone size={15} /> Compose Notice
                </button>
              </div>
            </div>

            <div className="mob-reg-section-head">
              <h2 className="mob-reg-section-title">Today&apos;s Classes ({todayDayName})</h2>
              <Link to="/faculty/timetable" style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)', textDecoration: 'none' }}>Timetable →</Link>
            </div>
            <div className="mob-reg-list">
              {todaySessions.length === 0 ? (
                <div className="mob-empty">No classes scheduled today.</div>
              ) : (
                todaySessions.map((s, idx) => (
                  <div
                    key={s.id || idx}
                    role="button"
                    tabIndex={0}
                    className="mob-reg-row"
                    onClick={() => navigate(`/faculty/attendance?course_id=${s.course_id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty/attendance?course_id=${s.course_id}`); } }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>
                        {s.course_code || s.course_short_name} · {s.course_name}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {s.start_time && s.end_time ? `${s.start_time}–${s.end_time}` : s.period_label} · {s.room_name || 'Room 101'}
                      </div>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', flexShrink: 0 }}>Mark →</span>
                  </div>
                ))
              )}
            </div>

            <div className="mob-reg-section-head">
              <h2 className="mob-reg-section-title">My Courses ({courses.length})</h2>
            </div>
            <div className="mob-reg-list">
              {courses.length === 0 ? (
                <div className="mob-empty">No courses assigned yet.</div>
              ) : (
                courses.map((c) => (
                  <div
                    key={c.course_id}
                    role="button"
                    tabIndex={0}
                    className="mob-reg-row"
                    onClick={() => navigate(`/faculty/courses/${c.course_id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty/courses/${c.course_id}`); } }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{c.code} · {c.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {(c.enrolled_students || []).length} students
                      </div>
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-900)', flexShrink: 0 }}>
                      {c.avg_attendance_pct != null ? formatPct(c.avg_attendance_pct) : 'Open →'}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div style={{ marginTop: 14, display: 'grid', gap: 12 }}>
              <NeedsAttentionPanel />
              {isMentor && <FollowUpsPanel />}
            </div>
          </>
        ) : (
          <div style={{ marginTop: 8 }}>
            <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
              <select
                aria-label="Filter by course"
                value={selectedCourseId}
                onChange={(e) => handleCourseTabChange(e.target.value)}
                className="mob-select"
              >
                <option value="all">All courses ({allAssignedStudents.length})</option>
                {courses.map((c) => (
                  <option key={c.course_id} value={String(c.course_id)}>{c.code} · {c.name}</option>
                ))}
              </select>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, roll no, or batch..."
                aria-label="Search assigned students"
                className="mob-input"
              />
            </div>

            <div className="mob-segmented">
              {[
                { key: 'all', label: `All (${stats.total})` },
                { key: 'safe', label: `Safe (${stats.safe})` },
                { key: 'watch', label: `Watch (${stats.watch})` },
                { key: 'risk', label: `At risk (${stats.risk})` },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={`mob-seg-btn ${statusFilter === s.key ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(s.key)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="mob-reg-list">
              {displayedStudents.length === 0 ? (
                <div className="mob-empty">No students match your filters.</div>
              ) : (
                displayedStudents.map((st, idx) => (
                  <div key={`${st.id}-${st.course_id}-${idx}`} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{st.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {st.roll_no || `S-${st.id}`} · {st.course_code} · {st.attended ?? 0} of {st.held ?? 0} attended
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: (st.attendance_pct ?? 0) >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)' }}>
                        {formatPct(st.attendance_pct)}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{st.band || 'Safe'}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
      <div style={{ maxWidth: 1440, margin: '0 auto', padding: 32, textAlign: 'center', background: 'var(--surface)', borderRadius: 'var(--radius-card)', border: '1px solid var(--border)' }}>
        <h2 style={{ fontFamily: 'var(--font-serif)', color: 'var(--ink-900)' }}>Unable to load teaching dashboard</h2>
        <p style={{ color: 'var(--text-muted)' }}>{error?.response?.data?.detail || error.message}</p>
        <Button variant="secondary" onClick={() => window.location.reload()}>Retry</Button>
      </div>
    );
  }

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">{user?.name || 'Faculty Home'}</h1>
          <div className="mob-reg-sub">
            {courses.length} courses · {uniqueStudentsCount} students{isMentor ? ` · ${mentees.length} mentees` : ''}
          </div>
        </div>

        <div className="mob-segmented" role="tablist" aria-label="Faculty sections" style={{ marginTop: 8 }}>
          <button
            type="button"
            role="tab"
            aria-selected={activeMainTab === 'overview'}
            className={`mob-seg-btn ${activeMainTab === 'overview' ? 'is-active' : ''}`}
            onClick={() => handleMainTabChange('overview')}
          >
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMainTab === 'assigned-students'}
            className={`mob-seg-btn ${activeMainTab === 'assigned-students' ? 'is-active' : ''}`}
            onClick={() => handleMainTabChange('assigned-students')}
          >
            Students ({uniqueStudentsCount})
          </button>
        </div>

        {activeMainTab === 'overview' ? (
          <>
            <div className="mob-action-card" style={{ display: 'grid', gap: 8 }}>
              <button
                type="button"
                className="mob-btn-primary"
                style={{ width: '100%' }}
                onClick={() => navigate('/faculty/attendance')}
              >
                <CheckCircle2 size={16} /> Mark Attendance
              </button>
              <div style={{ display: 'grid', gridTemplateColumns: isMentor ? '1fr 1fr' : '1fr', gap: 8 }}>
                {isMentor && (
                  <button type="button" className="mob-btn-secondary" onClick={() => navigate('/faculty/leave-inbox')}>
                    Leave Inbox
                  </button>
                )}
                <button type="button" className="mob-btn-secondary" onClick={() => navigate('/faculty/notices/compose')}>
                  <Megaphone size={15} /> Compose Notice
                </button>
              </div>
            </div>

            <div className="mob-reg-section-head">
              <h2 className="mob-reg-section-title">Today&apos;s Classes ({todayDayName})</h2>
              <Link to="/faculty/timetable" style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)', textDecoration: 'none' }}>Timetable →</Link>
            </div>
            <div className="mob-reg-list">
              {todaySessions.length === 0 ? (
                <div className="mob-empty">No classes scheduled today.</div>
              ) : (
                todaySessions.map((s, idx) => (
                  <div
                    key={s.id || idx}
                    role="button"
                    tabIndex={0}
                    className="mob-reg-row"
                    onClick={() => navigate(`/faculty/attendance?course_id=${s.course_id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty/attendance?course_id=${s.course_id}`); } }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>
                        {s.course_code || s.course_short_name} · {s.course_name}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {s.start_time && s.end_time ? `${s.start_time}–${s.end_time}` : s.period_label} · {s.room_name || 'Room 101'}
                      </div>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', flexShrink: 0 }}>Mark →</span>
                  </div>
                ))
              )}
            </div>

            <div className="mob-reg-section-head">
              <h2 className="mob-reg-section-title">My Courses ({courses.length})</h2>
            </div>
            <div className="mob-reg-list">
              {courses.length === 0 ? (
                <div className="mob-empty">No courses assigned yet.</div>
              ) : (
                courses.map((c) => (
                  <div
                    key={c.course_id}
                    role="button"
                    tabIndex={0}
                    className="mob-reg-row"
                    onClick={() => navigate(`/faculty/courses/${c.course_id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty/courses/${c.course_id}`); } }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{c.code} · {c.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {(c.enrolled_students || []).length} students
                      </div>
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-900)', flexShrink: 0 }}>
                      {c.avg_attendance_pct != null ? formatPct(c.avg_attendance_pct) : 'Open →'}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div style={{ marginTop: 14, display: 'grid', gap: 12 }}>
              <NeedsAttentionPanel />
              {isMentor && <FollowUpsPanel />}
            </div>
          </>
        ) : (
          <div style={{ marginTop: 8 }}>
            <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
              <select
                aria-label="Filter by course"
                value={selectedCourseId}
                onChange={(e) => handleCourseTabChange(e.target.value)}
                className="mob-select"
              >
                <option value="all">All courses ({allAssignedStudents.length})</option>
                {courses.map((c) => (
                  <option key={c.course_id} value={String(c.course_id)}>{c.code} · {c.name}</option>
                ))}
              </select>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, roll no, or batch..."
                aria-label="Search assigned students"
                className="mob-input"
              />
            </div>

            <div className="mob-segmented">
              {[
                { key: 'all', label: `All (${stats.total})` },
                { key: 'safe', label: `Safe (${stats.safe})` },
                { key: 'watch', label: `Watch (${stats.watch})` },
                { key: 'risk', label: `At risk (${stats.risk})` },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={`mob-seg-btn ${statusFilter === s.key ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(s.key)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="mob-reg-list">
              {displayedStudents.length === 0 ? (
                <div className="mob-empty">No students match your filters.</div>
              ) : (
                displayedStudents.map((st, idx) => (
                  <div key={`${st.id}-${st.course_id}-${idx}`} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{st.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {st.roll_no || `S-${st.id}`} · {st.course_code} · {st.attended ?? 0} of {st.held ?? 0} attended
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: (st.attendance_pct ?? 0) >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)' }}>
                        {formatPct(st.attendance_pct)}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{st.band || 'Safe'}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 'var(--space-8)' }}>
      <PageHeader
        title={`Welcome, ${user?.name || 'Faculty'}`}
        badge={(
          <span style={{ fontSize: 11, background: 'var(--surface)', color: 'var(--text-muted)', padding: '3px 10px', borderRadius: 'var(--radius-pill)', fontWeight: 700, textTransform: 'uppercase', border: '1px solid var(--border)' }}>
            {duties.join(' · ')}
          </span>
        )}
        description="Teaching & Mentorship Hub — manage courses, track assigned students, and upload attendance."
        lastUpdated={dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined}
        actions={(
          <>
            <Button variant="secondary" size="sm" icon={<Megaphone size={14} />} onClick={() => navigate('/notices/new')}>
              Compose Notice
            </Button>
            <Button variant="secondary" size="sm" icon={<Calendar size={14} />} onClick={() => navigate('/faculty/timetable')}>
              View Timetable
            </Button>
            <Button variant="primary" size="sm" icon={<Upload size={14} />} onClick={() => navigate('/faculty/attendance')}>
              Mark Attendance
            </Button>
          </>
        )}
      />

      <SummaryStrip
        items={[
          { label: 'Courses Taught', value: courses.length },
          { label: 'Enrolled Students', value: uniqueStudentsCount },
          { label: 'Assigned Mentees', value: isMentor ? mentees.length : '—' },
          { label: "Today's Classes", value: todaySessions.length },
        ]}
      />

      {/* Primary Top Navigation Tabs */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 'var(--space-6)', borderBottom: '1px solid var(--border)', paddingBottom: 'var(--space-3)', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => handleMainTabChange('overview')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            borderRadius: 'var(--radius-pill)',
            border: activeMainTab === 'overview' ? '1px solid var(--accent)' : '1px solid var(--border)',
            background: activeMainTab === 'overview' ? 'var(--accent)' : 'var(--surface)',
            color: activeMainTab === 'overview' ? 'var(--on-dark, #fff)' : 'var(--ink-900)',
            fontWeight: 700,
            fontSize: 14,
            cursor: 'pointer',
            boxShadow: activeMainTab === 'overview' ? '0 2px 8px rgba(0,0,0,0.08)' : 'none',
            transition: 'all 0.15s ease',
          }}
        >
          <BookOpen size={16} />
          Overview &amp; Schedule
          <span style={{
            fontSize: 11,
            padding: '2px 8px',
            borderRadius: 'var(--radius-pill)',
            background: activeMainTab === 'overview' ? 'rgba(255,255,255,0.22)' : 'var(--bg)',
            color: activeMainTab === 'overview' ? '#fff' : 'var(--text-muted)',
            fontWeight: 800,
          }}>
            {courses.length} Courses
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleMainTabChange('assigned-students')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            borderRadius: 'var(--radius-pill)',
            border: activeMainTab === 'assigned-students' ? '1px solid var(--accent)' : '1px solid var(--border)',
            background: activeMainTab === 'assigned-students' ? 'var(--accent)' : 'var(--surface)',
            color: activeMainTab === 'assigned-students' ? 'var(--on-dark, #fff)' : 'var(--ink-900)',
            fontWeight: 700,
            fontSize: 14,
            cursor: 'pointer',
            boxShadow: activeMainTab === 'assigned-students' ? '0 2px 8px rgba(0,0,0,0.08)' : 'none',
            transition: 'all 0.15s ease',
          }}
        >
          <Users size={16} />
          Assigned Students
          <span style={{
            fontSize: 11,
            padding: '2px 8px',
            borderRadius: 'var(--radius-pill)',
            background: activeMainTab === 'assigned-students' ? 'rgba(255,255,255,0.22)' : 'var(--accent-subtle, #e0e7ff)',
            color: activeMainTab === 'assigned-students' ? '#fff' : 'var(--accent)',
            fontWeight: 800,
          }}>
            {uniqueStudentsCount} Enrolled
          </span>
        </button>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* TAB 1: OVERVIEW & SCHEDULE                                   */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeMainTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          {/* 1. Needs attention this week (already flat DataTable) */}
          <NeedsAttentionPanel />

          {/* 2. My Teaching Courses as a DataTable */}
          <Section
            title={`My Teaching Courses (${courses.length})`}
            description="Active classes and assigned sections under your purview"
            actions={(
              <Button variant="secondary" size="sm" onClick={() => handleMainTabChange('assigned-students')}>
                <Users size={14} /> View Assigned Students →
              </Button>
            )}
          >
            <DataTable
              columns={[
                {
                  key: 'code',
                  label: 'Course',
                  sortValue: (c) => `${c.code} ${c.name}`,
                  render: (_, c) => (
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--ink-900)' }}>
                        {c.short_name ? `${c.short_name} · ` : ''}{c.code} — {c.name}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'enrolled',
                  label: 'Enrolled',
                  numeric: true,
                  sortValue: (c) => c.enrolled_count ?? c.enrolled_students?.length ?? 0,
                  render: (_, c) => c.enrolled_count ?? c.enrolled_students?.length ?? 0,
                },
                {
                  key: 'avg_attendance',
                  label: 'Avg Attendance',
                  numeric: true,
                  sortValue: (c) => c.avg_attendance ?? c.attendance_pct ?? -1,
                  render: (_, c) => formatPct(c.avg_attendance ?? c.attendance_pct),
                },
                {
                  key: 'at_risk_count',
                  label: 'At Risk',
                  numeric: true,
                  render: (val) => (
                    val > 0 ? (
                      <span style={{ fontSize: 11, fontWeight: 700, background: 'var(--risk-bg)', color: 'var(--risk-fg)', padding: '2px 8px', borderRadius: 'var(--radius-pill)' }}>
                        {val} at risk
                      </span>
                    ) : <span style={{ color: 'var(--text-muted)' }}>0</span>
                  ),
                },
                {
                  key: 'actions',
                  label: 'Actions',
                  align: 'right',
                  render: (_, c) => (
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                      <Button variant="secondary" size="sm" onClick={() => navigate(`/faculty/courses/${c.course_id}`)}>
                        Manage
                      </Button>
                      <Button variant="primary" size="sm" onClick={() => navigate(`/faculty/courses/${c.course_id}/attendance`)}>
                        Upload Attendance →
                      </Button>
                    </div>
                  ),
                },
              ]}
              rows={courses.map(c => ({ ...c, key: c.course_id }))}
              paginated={false}
              emptyTitle="No courses assigned"
              emptyMessage="Your assigned courses will appear here."
            />
          </Section>

          {/* 3. Today's Schedule + Course Sections (left) | Follow-ups Due (right) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-8)', alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
              <Section
                title={`Today's Teaching Schedule — ${todayDayName}`}
                divider={isCoordinator}
                actions={<Link to="/faculty/timetable" style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>Full Timetable →</Link>}
              >
                {todaySessions.length === 0 ? (
                  <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>No lectures or labs scheduled for today.</p>
                ) : (
                  <div style={{ borderTop: '1px solid var(--border)' }}>
                    {todaySessions.map(s => (
                      <div key={s.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--ink-900)' }}>
                            {s.course_short_name || s.short_name || s.course_code} · {s.course_name}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {s.room_name || 'Room 101'} · Section {s.section || 'A'} · {s.kind}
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

              {isCoordinator && (
                <Section
                  title="Course Sections"
                  divider={false}
                  actions={<Link to="/faculty/sections" style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>Compare →</Link>}
                >
                  <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                    Multi-section attendance gap tracking across assigned sections.
                  </p>
                </Section>
              )}
            </div>

            <div>
              <FollowUpsPanel daysAhead={7} />
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* TAB 2: ASSIGNED STUDENTS FOR EACH CLASS & COURSE              */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeMainTab === 'assigned-students' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          {/* Sub-Tabs: Each Course/Class has its own tab */}
          <div style={{ ...C.card, padding: 'var(--space-4) var(--space-6)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Select Course / Class Tab
                </span>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 17, color: 'var(--ink-900)', margin: '2px 0 0' }}>
                  Roster by Assigned Teaching Course
                </h3>
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Showing {stats.total} student record{stats.total === 1 ? '' : 's'}
              </span>
            </div>

            {/* Course Sub-Tab Buttons */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => handleCourseTabChange('all')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  borderRadius: 'var(--radius-pill)',
                  border: selectedCourseId === 'all' ? '1px solid var(--accent)' : '1px solid var(--border)',
                  background: selectedCourseId === 'all' ? 'var(--accent)' : 'var(--bg)',
                  color: selectedCourseId === 'all' ? 'var(--on-dark, #fff)' : 'var(--ink-900)',
                  fontWeight: selectedCourseId === 'all' ? 700 : 600,
                  fontSize: 13,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <School size={14} />
                All Classes &amp; Courses
                <span style={{
                  fontSize: 11,
                  padding: '1px 7px',
                  borderRadius: 'var(--radius-pill)',
                  background: selectedCourseId === 'all' ? 'rgba(255,255,255,0.22)' : 'var(--surface)',
                  color: selectedCourseId === 'all' ? '#fff' : 'var(--text-muted)',
                  border: '1px solid var(--border)',
                  fontWeight: 800,
                }}>
                  {allAssignedStudents.length}
                </span>
              </button>

              {courses.map(c => {
                const isSelected = String(selectedCourseId) === String(c.course_id);
                const count = c.enrolled_students?.length || 0;
                if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">{user?.name || 'Faculty Home'}</h1>
          <div className="mob-reg-sub">
            {courses.length} courses · {uniqueStudentsCount} students{isMentor ? ` · ${mentees.length} mentees` : ''}
          </div>
        </div>

        <div className="mob-segmented" role="tablist" aria-label="Faculty sections" style={{ marginTop: 8 }}>
          <button
            type="button"
            role="tab"
            aria-selected={activeMainTab === 'overview'}
            className={`mob-seg-btn ${activeMainTab === 'overview' ? 'is-active' : ''}`}
            onClick={() => handleMainTabChange('overview')}
          >
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMainTab === 'assigned-students'}
            className={`mob-seg-btn ${activeMainTab === 'assigned-students' ? 'is-active' : ''}`}
            onClick={() => handleMainTabChange('assigned-students')}
          >
            Students ({uniqueStudentsCount})
          </button>
        </div>

        {activeMainTab === 'overview' ? (
          <>
            <div className="mob-action-card" style={{ display: 'grid', gap: 8 }}>
              <button
                type="button"
                className="mob-btn-primary"
                style={{ width: '100%' }}
                onClick={() => navigate('/faculty/attendance')}
              >
                <CheckCircle2 size={16} /> Mark Attendance
              </button>
              <div style={{ display: 'grid', gridTemplateColumns: isMentor ? '1fr 1fr' : '1fr', gap: 8 }}>
                {isMentor && (
                  <button type="button" className="mob-btn-secondary" onClick={() => navigate('/faculty/leave-inbox')}>
                    Leave Inbox
                  </button>
                )}
                <button type="button" className="mob-btn-secondary" onClick={() => navigate('/faculty/notices/compose')}>
                  <Megaphone size={15} /> Compose Notice
                </button>
              </div>
            </div>

            <div className="mob-reg-section-head">
              <h2 className="mob-reg-section-title">Today&apos;s Classes ({todayDayName})</h2>
              <Link to="/faculty/timetable" style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)', textDecoration: 'none' }}>Timetable →</Link>
            </div>
            <div className="mob-reg-list">
              {todaySessions.length === 0 ? (
                <div className="mob-empty">No classes scheduled today.</div>
              ) : (
                todaySessions.map((s, idx) => (
                  <div
                    key={s.id || idx}
                    role="button"
                    tabIndex={0}
                    className="mob-reg-row"
                    onClick={() => navigate(`/faculty/attendance?course_id=${s.course_id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty/attendance?course_id=${s.course_id}`); } }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>
                        {s.course_code || s.course_short_name} · {s.course_name}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {s.start_time && s.end_time ? `${s.start_time}–${s.end_time}` : s.period_label} · {s.room_name || 'Room 101'}
                      </div>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', flexShrink: 0 }}>Mark →</span>
                  </div>
                ))
              )}
            </div>

            <div className="mob-reg-section-head">
              <h2 className="mob-reg-section-title">My Courses ({courses.length})</h2>
            </div>
            <div className="mob-reg-list">
              {courses.length === 0 ? (
                <div className="mob-empty">No courses assigned yet.</div>
              ) : (
                courses.map((c) => (
                  <div
                    key={c.course_id}
                    role="button"
                    tabIndex={0}
                    className="mob-reg-row"
                    onClick={() => navigate(`/faculty/courses/${c.course_id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty/courses/${c.course_id}`); } }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{c.code} · {c.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {(c.enrolled_students || []).length} students
                      </div>
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-900)', flexShrink: 0 }}>
                      {c.avg_attendance_pct != null ? formatPct(c.avg_attendance_pct) : 'Open →'}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div style={{ marginTop: 14, display: 'grid', gap: 12 }}>
              <NeedsAttentionPanel />
              {isMentor && <FollowUpsPanel />}
            </div>
          </>
        ) : (
          <div style={{ marginTop: 8 }}>
            <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
              <select
                aria-label="Filter by course"
                value={selectedCourseId}
                onChange={(e) => handleCourseTabChange(e.target.value)}
                className="mob-select"
              >
                <option value="all">All courses ({allAssignedStudents.length})</option>
                {courses.map((c) => (
                  <option key={c.course_id} value={String(c.course_id)}>{c.code} · {c.name}</option>
                ))}
              </select>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, roll no, or batch..."
                aria-label="Search assigned students"
                className="mob-input"
              />
            </div>

            <div className="mob-segmented">
              {[
                { key: 'all', label: `All (${stats.total})` },
                { key: 'safe', label: `Safe (${stats.safe})` },
                { key: 'watch', label: `Watch (${stats.watch})` },
                { key: 'risk', label: `At risk (${stats.risk})` },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={`mob-seg-btn ${statusFilter === s.key ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(s.key)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="mob-reg-list">
              {displayedStudents.length === 0 ? (
                <div className="mob-empty">No students match your filters.</div>
              ) : (
                displayedStudents.map((st, idx) => (
                  <div key={`${st.id}-${st.course_id}-${idx}`} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{st.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {st.roll_no || `S-${st.id}`} · {st.course_code} · {st.attended ?? 0} of {st.held ?? 0} attended
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: (st.attendance_pct ?? 0) >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)' }}>
                        {formatPct(st.attendance_pct)}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{st.band || 'Safe'}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
                  <button
                    key={c.course_id}
                    type="button"
                    onClick={() => handleCourseTabChange(c.course_id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '8px 16px',
                      borderRadius: 'var(--radius-pill)',
                      border: isSelected ? '1px solid var(--accent)' : '1px solid var(--border)',
                      background: isSelected ? 'var(--accent)' : 'var(--bg)',
                      color: isSelected ? 'var(--on-dark, #fff)' : 'var(--ink-900)',
                      fontWeight: isSelected ? 700 : 600,
                      fontSize: 13,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <span style={{
                      fontWeight: 800,
                      fontSize: 11,
                      padding: '2px 6px',
                      borderRadius: 4,
                      background: isSelected ? 'rgba(255,255,255,0.25)' : 'var(--surface)',
                      color: isSelected ? '#fff' : 'var(--accent)',
                      border: isSelected ? 'none' : '1px solid var(--border)',
                    }}>
                      {c.short_name || c.code}
                    </span>
                    <span>{c.name}</span>
                    <span style={{
                      fontSize: 11,
                      padding: '1px 7px',
                      borderRadius: 'var(--radius-pill)',
                      background: isSelected ? 'rgba(255,255,255,0.22)' : 'var(--surface)',
                      color: isSelected ? '#fff' : 'var(--text-muted)',
                      border: '1px solid var(--border)',
                      fontWeight: 800,
                    }}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Course Banner & Action Toolbar (when a course is selected) */}
          {activeCourse && (
            <div style={{ ...C.card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-4)', background: 'linear-gradient(to right, var(--surface), var(--bg))' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  {activeCourse.short_name && (
                    <span style={{ fontSize: 12, fontWeight: 800, background: 'var(--accent)', color: 'var(--on-dark, #fff)', padding: '3px 10px', borderRadius: 'var(--radius-pill)' }}>
                      {activeCourse.short_name}
                    </span>
                  )}
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', background: 'var(--surface)', padding: '2px 10px', borderRadius: 'var(--radius-pill)', border: '1px solid var(--border)' }}>
                    {activeCourse.code}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    · {activeCourse.credits || 4} Credits · {activeCourse.total_classes || 40} Planned Lectures
                  </span>
                </div>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 20, color: 'var(--ink-900)', margin: '0 0 4px' }}>
                  {activeCourse.name}
                </h2>
                <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                  Class Roster &amp; Student Attendance Performance
                </p>
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate(`/faculty/courses/${activeCourse.course_id}`)}
                >
                  <BookOpen size={14} style={{ marginRight: 6 }} />
                  Course Page
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => navigate(`/faculty/courses/${activeCourse.course_id}/attendance`)}
                >
                  <Upload size={14} style={{ marginRight: 6 }} />
                  Upload Attendance →
                </Button>
              </div>
            </div>
          )}

          {/* Metrics summary cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--space-4)' }}>
            <div style={{ ...C.card, padding: 'var(--space-4)', textAlign: 'center' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Total In Roster
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--ink-900)', margin: '4px 0 2px', fontVariantNumeric: 'tabular-nums' }}>
                {stats.total}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Assigned to this class</div>
            </div>

            <div style={{ ...C.card, padding: 'var(--space-4)', textAlign: 'center', background: 'var(--ok-bg)' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--on-dark)', textTransform: 'uppercase' }}>
                Safe (≥75%)
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--on-dark)', margin: '4px 0 2px', fontVariantNumeric: 'tabular-nums' }}>
                {stats.safe}
              </div>
              <div style={{ fontSize: 11, color: 'var(--on-dark)', opacity: 0.9 }}>Regular attendance</div>
            </div>

            <div style={{ ...C.card, padding: 'var(--space-4)', textAlign: 'center', background: 'var(--watch-bg)' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--watch-fg)', textTransform: 'uppercase' }}>
                Watch (65-74%)
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--watch-fg)', margin: '4px 0 2px', fontVariantNumeric: 'tabular-nums' }}>
                {stats.watch}
              </div>
              <div style={{ fontSize: 11, color: 'var(--watch-fg)', opacity: 0.85 }}>Borderline threshold</div>
            </div>

            <div style={{ ...C.card, padding: 'var(--space-4)', textAlign: 'center', background: 'var(--risk-bg)' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--risk-fg)', textTransform: 'uppercase' }}>
                At Risk (&lt;65%)
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--risk-fg)', margin: '4px 0 2px', fontVariantNumeric: 'tabular-nums' }}>
                {stats.risk}
              </div>
              <div style={{ fontSize: 11, color: 'var(--risk-fg)', opacity: 0.85 }}>Needs urgent action</div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div style={{ ...C.card, padding: 'var(--space-4)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder="Search assigned student by name, roll no, email, or batch..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px 9px 36px',
                  borderRadius: 'var(--radius-pill)',
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  fontSize: 13,
                  color: 'var(--ink-900)',
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4, marginRight: 4 }}>
                <Filter size={13} /> Status:
              </span>
              {[
                { id: 'all', label: 'All' },
                { id: 'safe', label: 'Safe (≥75%)' },
                { id: 'watch', label: 'Watch (65-74%)' },
                { id: 'risk', label: 'At Risk (<65%)' },
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 'var(--radius-pill)',
                    border: statusFilter === f.id ? '1px solid var(--accent)' : '1px solid var(--border)',
                    background: statusFilter === f.id ? 'var(--accent)' : 'var(--surface)',
                    color: statusFilter === f.id ? 'var(--on-dark, #fff)' : 'var(--text)',
                    fontSize: 12,
                    fontWeight: statusFilter === f.id ? 700 : 500,
                    cursor: 'pointer',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Assigned Students Roster Table */}
          <div style={{ ...C.card, padding: 0, overflow: 'hidden' }}>
            {displayedStudents.length === 0 ? (
              <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
                <Users size={32} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                <h4 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, color: 'var(--ink-900)', margin: '0 0 6px' }}>
                  No assigned students found
                </h4>
                <p style={{ fontSize: 13, margin: 0 }}>
                  {searchQuery || statusFilter !== 'all'
                    ? 'No students matched the active search or filter criteria.'
                    : 'No students are currently enrolled in this course.'}
                </p>
                {(searchQuery || statusFilter !== 'all') && (
                  <Button
                    variant="secondary"
                    size="sm"
                    style={{ marginTop: 14 }}
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                    }}
                  >
                    Clear Filters
                  </Button>
                )}
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>
                      <th style={{ padding: '12px 18px', fontWeight: 700, color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Student
                      </th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Roll No
                      </th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Batch / Class
                      </th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Course
                      </th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Classes Attended
                      </th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 140 }}>
                        Attendance %
                      </th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Status
                      </th>
                      <th style={{ padding: '12px 18px', fontWeight: 700, color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'right' }}>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedStudents.map((st, idx) => {
                      const pct = st.attendance_pct != null ? st.attendance_pct : 0;
                      const isHigh = pct >= 75;
                      const isMid = pct >= 65 && pct < 75;
                      const progressColor = isHigh
                        ? 'var(--ok-fg, #15803d)'
                        : isMid
                        ? 'var(--watch-fg, #b45309)'
                        : 'var(--risk-fg, #b91c1c)';

                      // Initials avatar
                      const initials = (st.name || 'ST')
                        .split(' ')
                        .map(n => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase();

                      if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">{user?.name || 'Faculty Home'}</h1>
          <div className="mob-reg-sub">
            {courses.length} courses · {uniqueStudentsCount} students{isMentor ? ` · ${mentees.length} mentees` : ''}
          </div>
        </div>

        <div className="mob-segmented" role="tablist" aria-label="Faculty sections" style={{ marginTop: 8 }}>
          <button
            type="button"
            role="tab"
            aria-selected={activeMainTab === 'overview'}
            className={`mob-seg-btn ${activeMainTab === 'overview' ? 'is-active' : ''}`}
            onClick={() => handleMainTabChange('overview')}
          >
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMainTab === 'assigned-students'}
            className={`mob-seg-btn ${activeMainTab === 'assigned-students' ? 'is-active' : ''}`}
            onClick={() => handleMainTabChange('assigned-students')}
          >
            Students ({uniqueStudentsCount})
          </button>
        </div>

        {activeMainTab === 'overview' ? (
          <>
            <div className="mob-action-card" style={{ display: 'grid', gap: 8 }}>
              <button
                type="button"
                className="mob-btn-primary"
                style={{ width: '100%' }}
                onClick={() => navigate('/faculty/attendance')}
              >
                <CheckCircle2 size={16} /> Mark Attendance
              </button>
              <div style={{ display: 'grid', gridTemplateColumns: isMentor ? '1fr 1fr' : '1fr', gap: 8 }}>
                {isMentor && (
                  <button type="button" className="mob-btn-secondary" onClick={() => navigate('/faculty/leave-inbox')}>
                    Leave Inbox
                  </button>
                )}
                <button type="button" className="mob-btn-secondary" onClick={() => navigate('/faculty/notices/compose')}>
                  <Megaphone size={15} /> Compose Notice
                </button>
              </div>
            </div>

            <div className="mob-reg-section-head">
              <h2 className="mob-reg-section-title">Today&apos;s Classes ({todayDayName})</h2>
              <Link to="/faculty/timetable" style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)', textDecoration: 'none' }}>Timetable →</Link>
            </div>
            <div className="mob-reg-list">
              {todaySessions.length === 0 ? (
                <div className="mob-empty">No classes scheduled today.</div>
              ) : (
                todaySessions.map((s, idx) => (
                  <div
                    key={s.id || idx}
                    role="button"
                    tabIndex={0}
                    className="mob-reg-row"
                    onClick={() => navigate(`/faculty/attendance?course_id=${s.course_id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty/attendance?course_id=${s.course_id}`); } }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>
                        {s.course_code || s.course_short_name} · {s.course_name}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {s.start_time && s.end_time ? `${s.start_time}–${s.end_time}` : s.period_label} · {s.room_name || 'Room 101'}
                      </div>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', flexShrink: 0 }}>Mark →</span>
                  </div>
                ))
              )}
            </div>

            <div className="mob-reg-section-head">
              <h2 className="mob-reg-section-title">My Courses ({courses.length})</h2>
            </div>
            <div className="mob-reg-list">
              {courses.length === 0 ? (
                <div className="mob-empty">No courses assigned yet.</div>
              ) : (
                courses.map((c) => (
                  <div
                    key={c.course_id}
                    role="button"
                    tabIndex={0}
                    className="mob-reg-row"
                    onClick={() => navigate(`/faculty/courses/${c.course_id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty/courses/${c.course_id}`); } }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{c.code} · {c.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {(c.enrolled_students || []).length} students
                      </div>
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-900)', flexShrink: 0 }}>
                      {c.avg_attendance_pct != null ? formatPct(c.avg_attendance_pct) : 'Open →'}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div style={{ marginTop: 14, display: 'grid', gap: 12 }}>
              <NeedsAttentionPanel />
              {isMentor && <FollowUpsPanel />}
            </div>
          </>
        ) : (
          <div style={{ marginTop: 8 }}>
            <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
              <select
                aria-label="Filter by course"
                value={selectedCourseId}
                onChange={(e) => handleCourseTabChange(e.target.value)}
                className="mob-select"
              >
                <option value="all">All courses ({allAssignedStudents.length})</option>
                {courses.map((c) => (
                  <option key={c.course_id} value={String(c.course_id)}>{c.code} · {c.name}</option>
                ))}
              </select>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, roll no, or batch..."
                aria-label="Search assigned students"
                className="mob-input"
              />
            </div>

            <div className="mob-segmented">
              {[
                { key: 'all', label: `All (${stats.total})` },
                { key: 'safe', label: `Safe (${stats.safe})` },
                { key: 'watch', label: `Watch (${stats.watch})` },
                { key: 'risk', label: `At risk (${stats.risk})` },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={`mob-seg-btn ${statusFilter === s.key ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(s.key)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="mob-reg-list">
              {displayedStudents.length === 0 ? (
                <div className="mob-empty">No students match your filters.</div>
              ) : (
                displayedStudents.map((st, idx) => (
                  <div key={`${st.id}-${st.course_id}-${idx}`} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{st.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {st.roll_no || `S-${st.id}`} · {st.course_code} · {st.attended ?? 0} of {st.held ?? 0} attended
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: (st.attendance_pct ?? 0) >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)' }}>
                        {formatPct(st.attendance_pct)}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{st.band || 'Safe'}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
                        <tr
                          key={`${st.id}-${st.course_id}-${idx}`}
                          style={{
                            borderBottom: '1px solid var(--border)',
                            transition: 'background 0.15s ease',
                          }}
                        >
                          {/* Student Info */}
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              <div style={{
                                width: 34,
                                height: 34,
                                borderRadius: '50%',
                                background: 'var(--accent)',
                                color: 'var(--on-dark, #fff)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 800,
                                fontSize: 12,
                                flexShrink: 0,
                              }}>
                                {initials}
                              </div>
                              <div>
                                <div style={{ fontWeight: 700, color: 'var(--ink-900)' }}>
                                  {st.name}
                                </div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>
                                  {st.email}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Roll No */}
                          <td style={{ padding: '14px 16px' }}>
                            <span style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              fontSize: 12,
                              color: 'var(--ink-900)',
                              background: 'var(--bg)',
                              padding: '3px 8px',
                              borderRadius: 6,
                              border: '1px solid var(--border)',
                            }}>
                              {st.roll_no || 'N/A'}
                            </span>
                          </td>

                          {/* Batch */}
                          <td style={{ padding: '14px 16px', color: 'var(--text)' }}>
                            <span style={{ fontSize: 12, fontWeight: 600 }}>
                              {st.batch || 'Batch A'}
                            </span>
                          </td>

                          {/* Course Short Name & Code */}
                          <td style={{ padding: '14px 16px' }}>
                            {st.coursesList && st.coursesList.length > 0 ? (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                {st.coursesList.map(crs => (
                                  <span key={crs.id} style={{
                                    fontWeight: 800,
                                    fontSize: 11,
                                    padding: '2px 7px',
                                    borderRadius: 'var(--radius-pill)',
                                    background: 'var(--accent)',
                                    color: 'var(--on-dark, #fff)',
                                  }} title={crs.name}>
                                    {crs.short_name || crs.code}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                {st.course_short_name && (
                                  <span style={{
                                    fontWeight: 800,
                                    fontSize: 11,
                                    padding: '2px 7px',
                                    borderRadius: 'var(--radius-pill)',
                                    background: 'var(--accent)',
                                    color: 'var(--on-dark, #fff)',
                                  }}>
                                    {st.course_short_name}
                                  </span>
                                )}
                                <span style={{
                                  fontWeight: 600,
                                  fontSize: 11,
                                  color: 'var(--text-muted)',
                                }}>
                                  {st.course_code}
                                </span>
                              </div>
                            )}
                          </td>

                          {/* Classes Held / Attended */}
                          <td style={{ padding: '14px 16px' }}>
                            <div style={{ fontWeight: 700, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>
                              {st.attended ?? 0} <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>/ {st.held ?? 0}</span>
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                              attended sessions
                            </div>
                          </td>

                          {/* Attendance Progress Bar */}
                          <td style={{ padding: '14px 16px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{
                                flex: 1,
                                height: 6,
                                background: 'var(--bg)',
                                borderRadius: 3,
                                overflow: 'hidden',
                                border: '1px solid var(--border)',
                              }}>
                                <div style={{
                                  width: `${Math.min(100, Math.max(0, pct))}%`,
                                  height: '100%',
                                  background: progressColor,
                                  borderRadius: 3,
                                  transition: 'width 0.3s ease',
                                }} />
                              </div>
                              <span style={{
                                fontWeight: 800,
                                fontSize: 12,
                                color: progressColor,
                                minWidth: 42,
                                textAlign: 'right',
                                fontVariantNumeric: 'tabular-nums',
                              }}>
                                {formatPct(pct)}
                              </span>
                            </div>
                          </td>

                          {/* Status Badge */}
                          <td style={{ padding: '14px 16px' }}>
                            <StatusBadge band={st.band} size="sm" />
                          </td>

                          {/* Actions */}
                          <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <Link
                                to={`/faculty/courses/${st.course_id}/attendance`}
                                title="Upload / Mark Attendance"
                                style={{
                                  padding: '5px 10px',
                                  background: 'var(--bg)',
                                  border: '1px solid var(--border)',
                                  borderRadius: 'var(--radius-pill)',
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: 'var(--ink-900)',
                                  textDecoration: 'none',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <Upload size={12} />
                                Attendance
                              </Link>
                              <Link
                                to={`/notices?target=${encodeURIComponent(st.email)}`}
                                title="Send Notice to Student"
                                style={{
                                  padding: '5px 10px',
                                  background: 'var(--surface)',
                                  border: '1px solid var(--border)',
                                  borderRadius: 'var(--radius-pill)',
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: 'var(--accent)',
                                  textDecoration: 'none',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <Megaphone size={12} />
                                Notice
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
