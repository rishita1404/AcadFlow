import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { facultyApi } from '../api/endpoints.js';
import InterventionModal from './InterventionModal.jsx';
import DataTable from './ui/DataTable.jsx';
import Button from './ui/Button.jsx';
import { AlertTriangle, TrendingDown, CheckCircle2, MessageSquare } from 'lucide-react';
import { selectStyle } from '../styles/pageStyles.js';

export default function NeedsAttentionPanel({ courseId = null }) {
  const [selectedStudentForAction, setSelectedStudentForAction] = useState(null);
  const [filterCourse, setFilterCourse] = useState('all');

  const {
    data: attentionList = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['faculty-needs-attention', courseId],
    queryFn: () =>
      facultyApi.getNeedsAttention(courseId).then((r) => r.data || []),
  });

  const uniqueCourses = Array.from(
    new Set(attentionList.map((item) => item.course_code))
  );

  const filteredList = attentionList.filter((item) => {
    if (filterCourse === 'all') return true;
    return item.course_code === filterCourse;
  });

  const columns = [
    {
      key: 'name',
      label: 'Student',
      sortValue: (item) => `${item.name} ${item.roll_no}`,
      render: (_, item) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--ink-900)' }}>{item.name}</div>
          <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
            ({item.roll_no})
          </div>
        </div>
      ),
    },
    {
      key: 'course_code',
      label: 'Course',
      render: (val) => (
        <span style={{
          padding: '2px 8px',
          borderRadius: 'var(--radius-pill)',
          background: 'var(--bg)',
          border: '1px solid var(--border)',
          fontSize: 11,
          fontWeight: 700,
          color: 'var(--accent)',
        }}>
          {val}
        </span>
      ),
    },
    {
      key: 'current_band_label',
      label: 'Band',
      render: (_, item) => {
        const isCritical =
          item.current_band === 'Critical' || item.current_band === 'At risk';
        return (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '3px 10px',
              borderRadius: 'var(--radius-pill)',
              fontSize: 11,
              fontWeight: 700,
              background: isCritical ? 'var(--crit-bg)' : 'var(--watch-bg)',
              color: isCritical ? 'var(--crit-fg)' : 'var(--watch-fg)',
              whiteSpace: 'nowrap',
            }}
          >
            {isCritical ? <AlertTriangle size={12} /> : <TrendingDown size={12} />}
            {item.current_band_label}
          </span>
        );
      },
    },
    {
      key: 'what_changed',
      label: 'What Changed & Next Step',
      sortValue: (item) => item.what_changed,
      render: (_, item) => (
        <div style={{ fontSize: 12, lineHeight: 1.45, maxWidth: 460 }}>
          <div style={{ color: 'var(--ink-900)' }}>
            <strong>What changed: </strong>
            {item.what_changed}
          </div>
          <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
            <strong>Suggested next step: </strong>
            {item.suggested_next_step}
          </div>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (_, item) => (
        <Button
          variant="primary"
          size="sm"
          icon={<MessageSquare size={12} />}
          onClick={() => setSelectedStudentForAction(item)}
        >
          Log action
        </Button>
      ),
    },
  ];

  return (
    <section style={{ marginBottom: 'var(--space-6)' }}>
      {/* Section Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 'var(--space-3)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h2
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: 19,
                fontWeight: 600,
                color: 'var(--ink-900)',
                margin: 0,
              }}
            >
              Needs Attention This Week
            </h2>
            <span
              style={{
                padding: '2px 9px',
                borderRadius: 'var(--radius-pill)',
                fontSize: 11,
                fontWeight: 700,
                background: attentionList.length > 0 ? 'var(--watch-bg)' : 'var(--ok-bg)',
                color: attentionList.length > 0 ? 'var(--watch-fg)' : 'var(--on-dark)',
              }}
            >
              {`${attentionList.length} student${attentionList.length === 1 ? '' : 's'}`}
            </span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '4px 0 0' }}>
            Students who missed 2+ consecutive classes or dropped a risk band since last week.
          </p>
        </div>

        {uniqueCourses.length > 1 && (
          <select
            aria-label="Filter needs attention by course"
            value={filterCourse}
            onChange={(e) => setFilterCourse(e.target.value)}
            style={selectStyle}
          >
            <option value="all">All Courses ({attentionList.length})</option>
            {uniqueCourses.map((c) => (
              <option key={c} value={c}>
                {c} ({attentionList.filter((i) => i.course_code === c).length})
              </option>
            ))}
          </select>
        )}
      </div>

      {!isLoading && filteredList.length === 0 ? (
        <div
          style={{
            padding: '20px 16px',
            borderRadius: 'var(--radius-input)',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            color: 'var(--ink-900)',
            fontSize: 13,
          }}
        >
          <CheckCircle2 size={18} style={{ color: 'var(--ok-fg)', flexShrink: 0 }} />
          <div>
            <strong style={{ display: 'block', color: 'var(--ink-900)' }}>All students are on track this week</strong>
            <span style={{ color: 'var(--text-muted)' }}>
              No consecutive absences or risk band drops detected across your enrolled roster.
            </span>
          </div>
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={filteredList.map((item) => ({ ...item, key: `${item.student_id}-${item.course_id}` }))}
          loading={isLoading}
          pageSize={8}
          maxHeight={440}
          emptyTitle="No students flagged"
          emptyMessage="All students in this course are maintaining steady attendance."
        />
      )}

      {selectedStudentForAction && (
        <InterventionModal
          isOpen={true}
          onClose={() => setSelectedStudentForAction(null)}
          studentId={selectedStudentForAction.student_id}
          studentName={selectedStudentForAction.name}
          courseId={selectedStudentForAction.course_id}
          courseName={`${selectedStudentForAction.course_code} · ${selectedStudentForAction.course_name}`}
          onSuccess={() => {
            setSelectedStudentForAction(null);
            refetch();
          }}
        />
      )}
    </section>
  );
}
