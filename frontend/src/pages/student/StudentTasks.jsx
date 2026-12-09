import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { tasksApi, courseApi } from '../../api/endpoints.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import { formatShortDate } from '../../utils/format.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SummaryStrip from '../../components/ui/SummaryStrip.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import Button from '../../components/ui/Button.jsx';
import { Skeleton, ErrorState } from '../../components/ui/Skeleton.jsx';
import { selectStyle } from '../../styles/pageStyles.js';
import { Search, CheckCircle2, AlertCircle, Clock } from 'lucide-react';

export default function StudentTasks() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const selectedCourse = searchParams.get('course') || 'all';
  const searchQuery = searchParams.get('q') || '';

  const setParam = (key, val, defaultVal = '') => {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      if (!val || val === defaultVal) p.delete(key);
      else p.set(key, val);
      return p;
    }, { replace: true });
  };

  const { data: courses = [] } = useQuery({
    queryKey: ['student-courses-filter'],
    queryFn: () => courseApi.list().then(r => r.data.items || r.data).catch(() => []),
  });

  const { data: allTasks = [], isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ['student-tasks-list'],
    queryFn: () => tasksApi.getMyTasks(90).then(r => r.data),
  });

  if (isLoading) return <Skeleton lines={8} />;
  if (error) return <ErrorState message={error?.response?.data?.detail || error.message} retry={() => window.location.reload()} />;

  let filtered = allTasks;
  if (selectedCourse !== 'all') filtered = filtered.filter(t => t.course_code === selectedCourse);

  const thisWeekTasks = filtered.filter(t => !t.submitted && t.days_remaining !== null && t.days_remaining >= 0 && t.days_remaining <= 7);
  const upcomingTasks = filtered.filter(t => !t.submitted && (t.days_remaining === null || t.days_remaining >= 0));
  const submittedTasks = filtered.filter(t => t.submitted);
  const missedTasks = filtered.filter(t => !t.submitted && t.days_remaining !== null && t.days_remaining < 0);

  const tab = urlTab || (
    missedTasks.length > 0 ? 'missed'
      : upcomingTasks.length > 0 ? 'upcoming'
      : thisWeekTasks.length > 0 ? 'this_week'
      : submittedTasks.length > 0 ? 'submitted'
      : 'upcoming'
  );

  let currentList = upcomingTasks;
  if (tab === 'all') currentList = filtered;
  else if (tab === 'this_week') currentList = thisWeekTasks;
  else if (tab === 'submitted') currentList = submittedTasks;
  else if (tab === 'missed') currentList = missedTasks;

  const emptyMessageByTab = {
    all: 'No tasks or deadlines found.',
    upcoming: 'No upcoming tasks scheduled right now.',
    this_week: 'Nothing due in the next 7 days.',
    submitted: 'No submitted tasks recorded yet.',
    missed: "You're up to date — nothing overdue.",
  };

  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined;

  const columns = [
    {
      key: 'title',
      label: 'Task / Title',
      sortValue: (t) => t.title,
      render: (_, task) => (
        <div>
          {task.type === 'notice' && (
            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', background: 'var(--watch-bg)', color: 'var(--watch-fg)', borderRadius: 'var(--radius-pill)', marginRight: 6 }}>
              NOTICE
            </span>
          )}
          <strong style={{ color: 'var(--ink-900)', fontSize: 13 }}>{task.title}</strong>
          {task.course_name && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{task.course_name}</div>}
        </div>
      ),
    },
    {
      key: 'course_code',
      label: 'Course',
      render: (val) => (
        <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 'var(--radius-pill)', background: 'var(--bg)', color: 'var(--accent)', border: '1px solid var(--border)' }}>
          {val}
        </span>
      ),
    },
    {
      key: 'due_at',
      label: 'Due & Countdown',
      numeric: true,
      sortValue: (t) => t.due_at || '',
      render: (_, task) => {
        const isUrgent = task.days_remaining !== null && task.days_remaining <= 2 && !task.submitted;
        const isOverdue = task.days_remaining !== null && task.days_remaining < 0;
        return (
          <div>
            <div style={{ fontWeight: 600, color: 'var(--text)' }}>{task.due_at?.slice(0, 10) || '—'}</div>
            {task.days_remaining != null && (
              <div style={{ fontSize: 11, color: isOverdue ? 'var(--crit-fg)' : isUrgent ? 'var(--must-attend)' : 'var(--text-muted)', fontWeight: isUrgent || isOverdue ? 700 : 400 }}>
                {task.days_remaining < 0 ? `${Math.abs(task.days_remaining)}d overdue` : `${task.days_remaining}d remaining`}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      label: 'Status',
      sortValue: (t) => (t.submitted ? 'Submitted' : (t.days_remaining < 0 ? 'Overdue' : 'Pending')),
      render: (_, task) => {
        const isUrgent = task.days_remaining !== null && task.days_remaining <= 2 && !task.submitted;
        const isOverdue = task.days_remaining !== null && task.days_remaining < 0;
        if (task.submitted) return <span style={{ padding: '3px 10px', borderRadius: 'var(--radius-pill)', background: 'var(--ok-bg)', color: 'var(--on-dark)', fontSize: 11, fontWeight: 700 }}>Submitted</span>;
        if (isOverdue) return <span style={{ padding: '3px 10px', borderRadius: 'var(--radius-pill)', background: 'var(--crit-bg)', color: 'var(--crit-fg)', fontSize: 11, fontWeight: 700 }}>Overdue</span>;
        if (isUrgent) return <span style={{ padding: '3px 10px', borderRadius: 'var(--radius-pill)', background: 'var(--risk-bg)', color: 'var(--risk-fg)', fontSize: 11, fontWeight: 700 }}>Due Soon</span>;
        return <span style={{ padding: '3px 10px', borderRadius: 'var(--radius-pill)', background: 'var(--bg)', color: 'var(--text-muted)', fontSize: 11, border: '1px solid var(--border)' }}>Pending</span>;
      },
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (_, task) => {
        const isNotice = task.type === 'notice';
        return (
          <Button
            variant={task.submitted || isNotice ? 'secondary' : 'primary'}
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              isNotice ? navigate('/student/notices') : navigate(`/student/assignments/${task.id}`);
            }}
          >
            {isNotice ? 'View Notice' : task.submitted ? 'View' : 'Submit →'}
          </Button>
        );
      },
    },
  ];

  const TABS = [
    { key: 'all', label: 'All', badge: filtered.length, content: null },
    { key: 'missed', label: 'Overdue', badge: missedTasks.length, content: null },
    { key: 'upcoming', label: 'Upcoming', badge: upcomingTasks.length, content: null },
    { key: 'this_week', label: 'This Week', badge: thisWeekTasks.length, content: null },
    { key: 'submitted', label: 'Submitted', badge: submittedTasks.length, content: null },
  ];

  if (isMobile) {
    const visibleList = searchQuery.trim()
      ? currentList.filter(t => `${t.title} ${t.course_code} ${t.course_name || ''}`.toLowerCase().includes(searchQuery.trim().toLowerCase()))
      : currentList;

    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">Tasks</h1>
          <div className="mob-reg-sub">
            {upcomingTasks.length} upcoming · {missedTasks.length} overdue · {submittedTasks.length} submitted
          </div>
        </div>

        <div style={{ display: 'grid', gap: 8, margin: '12px 0 8px' }}>
          <div style={{ position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: 14, color: 'var(--text-muted)', pointerEvents: 'none' }} />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setParam('q', e.target.value)}
              placeholder="Search tasks or courses..."
              aria-label="Search tasks"
              className="mob-input"
              style={{ paddingLeft: 36 }}
            />
          </div>
          <select
            aria-label="Filter by course"
            value={selectedCourse}
            onChange={(e) => setParam('course', e.target.value, 'all')}
            className="mob-select"
          >
            <option value="all">All courses</option>
            {courses.map(c => <option key={c.id} value={c.code}>{c.code} · {c.name}</option>)}
          </select>
        </div>

        <div className="mob-segmented" role="tablist" aria-label="Task categories">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`mob-seg-btn ${tab === t.key ? 'is-active' : ''}`}
              onClick={() => setParam('tab', t.key)}
            >
              {t.label} ({t.badge})
            </button>
          ))}
        </div>

        <div className="mob-reg-list">
          {visibleList.length === 0 ? (
            <div className="mob-empty">{emptyMessageByTab[tab] || 'No tasks here.'}</div>
          ) : (
            visibleList.map((task) => {
              const isNotice = task.type === 'notice';
              const isOverdue = !task.submitted && task.days_remaining !== null && task.days_remaining < 0;
              const isUrgent = !task.submitted && task.days_remaining !== null && task.days_remaining >= 0 && task.days_remaining <= 2;
              const StatusIcon = task.submitted ? CheckCircle2 : isOverdue ? AlertCircle : Clock;
              const statusColor = task.submitted ? 'var(--ok-fg)' : isOverdue ? 'var(--crit-fg)' : isUrgent ? 'var(--watch-fg)' : 'var(--text-muted)';
              const statusText = task.submitted
                ? 'Submitted'
                : isOverdue
                  ? `${Math.abs(task.days_remaining)}d late`
                  : task.days_remaining != null
                    ? `${task.days_remaining}d left`
                    : 'Pending';

              return (
                <div
                  key={`${task.type}-${task.id}`}
                  role="button"
                  tabIndex={0}
                  className="mob-reg-row"
                  onClick={() => isNotice ? navigate('/student/notices') : navigate(`/student/assignments/${task.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      isNotice ? navigate('/student/notices') : navigate(`/student/assignments/${task.id}`);
                    }
                  }}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, cursor: 'pointer' }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-900)' }}>{task.title}</div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                      {isNotice ? 'Notice · ' : ''}{task.course_code} · Due {formatShortDate(task.due_at)}
                    </div>
                  </div>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 700, color: statusColor, whiteSpace: 'nowrap', flexShrink: 0 }}>
                    <StatusIcon size={14} /> {statusText}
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
    <div style={{ maxWidth: 1280, margin: '0 auto', paddingBottom: 'var(--space-8)' }}>
      <PageHeader
        title="Academic Tasks & Deadlines"
        description="Assignments, lab submissions, and notice deadlines with automated reminder triggers."
        lastUpdated={lastUpdated}
        actions={(
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <label htmlFor="tasks-course-filter" style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>
              Course:
            </label>
            <select
              id="tasks-course-filter"
              value={selectedCourse}
              onChange={e => setParam('course', e.target.value, 'all')}
              style={selectStyle}
            >
              <option value="all">All Courses</option>
              {courses.map(c => <option key={c.id} value={c.code}>{c.code} – {c.name}</option>)}
            </select>
          </div>
        )}
      />

      <SummaryStrip
        items={[
          { label: 'Upcoming', value: upcomingTasks.length },
          { label: 'Due This Week', value: thisWeekTasks.length, color: thisWeekTasks.length > 0 ? 'var(--risk-fg)' : 'var(--ok-fg)' },
          { label: 'Submitted', value: submittedTasks.length, color: 'var(--ok-fg)' },
          { label: 'Missed', value: missedTasks.length, color: missedTasks.length > 0 ? 'var(--crit-fg)' : 'var(--text)' },
        ]}
      />

      <Tabs
        tabs={TABS}
        value={tab}
        onChange={(k) => setParam('tab', k)}
        style={{ marginBottom: 'var(--space-4)' }}
      />

      <DataTable
        columns={columns}
        rows={currentList}
        searchable
        searchPlaceholder="Search tasks or courses..."
        searchValue={searchQuery}
        onSearchChange={(val) => setParam('q', val)}
        onRowClick={(task) => (task.type === 'notice' ? navigate('/student/notices') : navigate(`/student/assignments/${task.id}`))}
        emptyTitle="No tasks here"
        emptyMessage="You're all clear in this category."
      />
    </div>
  );
}
