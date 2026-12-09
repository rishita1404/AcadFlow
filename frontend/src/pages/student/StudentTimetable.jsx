import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { timetableApi } from '../../api/endpoints.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import { Skeleton, ErrorState } from '../../components/ui/Skeleton.jsx';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIOD_DEFS = [
  { key: 'P1', label: 'P1 (09:00 – 10:00)' },
  { key: 'P2', label: 'P2 (10:00 – 11:00)' },
  { key: 'P3', label: 'P3 (11:15 – 12:15)' },
  { key: 'P4', label: 'P4 (12:15 – 13:15)' },
  { key: 'P5', label: 'P5 (14:00 – 15:00)' },
  { key: 'P6', label: 'P6 (15:00 – 16:00)' },
];

const KIND_COLORS = {
  lecture: { bg: 'var(--bg)', text: 'var(--accent)' },
  lab: { bg: 'var(--watch-bg)', text: 'var(--watch-fg)' },
  tutorial: { bg: 'var(--risk-bg)', text: 'var(--risk-fg)' },
};

export default function StudentTimetable() {
  const navigate = useNavigate();

  const { data: slots = [], isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ['student-timetable'],
    queryFn: () => timetableApi.getMyTimetable().then(r => r.data || []),
  });

  const todayIndex = new Date().getDay();
  const currentWeekday = todayIndex > 0 && todayIndex <= 6 ? DAYS[todayIndex - 1] : null;
  const isMobile = useIsMobile();
  const [selectedDay, setSelectedDay] = useState(() => currentWeekday || 'Monday');
  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined;

  if (isLoading) {
    return (
      <div style={{ maxWidth: 1440, margin: '0 auto' }}>
        <Skeleton lines={8} />
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error?.response?.data?.detail || error.message} retry={() => window.location.reload()} />;
  }

  const slotGrid = {};
  DAYS.forEach(d => { slotGrid[d] = {}; });
  slots.forEach(s => {
    const day = s.day_name || DAYS[s.day] || 'Monday';
    if (!slotGrid[day]) slotGrid[day] = {};
    if (!slotGrid[day][s.period_label]) slotGrid[day][s.period_label] = [];
    slotGrid[day][s.period_label].push(s);
  });

  const hasAnyClash = slots.some(s => s.is_clash);

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">Timetable</h1>
          <div className="mob-reg-sub">
            {hasAnyClash ? 'Schedule clash detected' : 'Published semester schedule'}
          </div>
        </div>

        {hasAnyClash && (
          <div className="mob-action-card" style={{ borderColor: 'var(--crit-fg)', color: 'var(--crit-fg)', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600 }}>
            <AlertTriangle size={16} /> Overlapping sessions detected on this timetable.
          </div>
        )}

        <div className="mob-segmented" role="tablist" aria-label="Select day" style={{ marginTop: 8 }}>
          {DAYS.map((day) => {
            const isToday = day === currentWeekday;
            return (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={selectedDay === day}
                className={`mob-seg-btn ${selectedDay === day ? 'is-active' : ''}`}
                onClick={() => setSelectedDay(day)}
              >
                {day.slice(0, 3)}{isToday ? ' (Today)' : ''}
              </button>
            );
          })}
        </div>

        <div className="mob-reg-list">
          {PERIOD_DEFS.map((periodDef) => {
            const cellSlots = slotGrid[selectedDay]?.[periodDef.key] || [];
            const timeLabel = periodDef.label.replace(/^P\d+\s*\((.*)\)$/, '$1');
            if (cellSlots.length === 0) {
              return (
                <div key={periodDef.key} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-muted)' }}>
                  <span style={{ fontSize: 14, fontFamily: 'var(--font-mono)' }}>{periodDef.key} · {timeLabel}</span>
                  <span style={{ fontSize: 14 }}>Free</span>
                </div>
              );
            }
            return cellSlots.map((slot) => (
              <div
                key={slot.id}
                role="button"
                tabIndex={0}
                className={`mob-reg-row ${selectedDay === currentWeekday ? 'is-highlight' : ''}`}
                onClick={() => navigate(`/student/courses/${slot.course_id}`)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/student/courses/${slot.course_id}`); } }}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>
                    {slot.course_code || slot.course_short_name} · {slot.course_name}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent)', flexShrink: 0 }}>
                    {slot.kind}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: 'var(--text-muted)', marginTop: 4 }}>
                  <Clock size={14} /> {timeLabel} · {slot.room_name || 'Room 101'} · {slot.teacher_name}
                </div>
              </div>
            ));
          })}
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 'var(--space-8)', color: 'var(--text)' }}>
      <PageHeader
        title="Weekly Academic Timetable"
        badge={(
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            background: 'var(--ok-bg)', color: 'var(--on-dark)',
            padding: '3px 10px', borderRadius: 'var(--radius-pill)', fontWeight: 600, fontSize: 11,
          }}>
            <CheckCircle2 size={12} /> Published Active Schedule
          </span>
        )}
        description="Mon–Sat class schedule with assigned lecture halls, laboratories, and instructors."
        lastUpdated={lastUpdated}
        actions={(
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 10, height: 10, background: KIND_COLORS.lecture.bg, border: '1px solid var(--border)', borderRadius: 2 }} /> Lecture
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 10, height: 10, background: KIND_COLORS.lab.bg, border: '1px solid var(--border)', borderRadius: 2 }} /> Lab
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 10, height: 10, background: KIND_COLORS.tutorial.bg, border: '1px solid var(--border)', borderRadius: 2 }} /> Tutorial
            </span>
          </div>
        )}
      />

      {hasAnyClash && (
        <div style={{
          background: 'var(--crit-bg)', border: '1px solid var(--crit-fg)', color: 'var(--crit-fg)',
          padding: '10px 16px', borderRadius: 'var(--radius-input)', marginBottom: 'var(--space-4)', fontSize: 13,
          display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600,
        }}>
          <AlertTriangle size={16} /> Overlapping class sessions scheduled in your timetable. Please review stacked slots below.
        </div>
      )}

      <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', background: 'var(--surface)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <thead>
            <tr style={{ background: 'var(--ink-900)', borderBottom: '1px solid var(--border)' }}>
              <th style={{ width: 130, padding: '12px 14px', fontSize: 12, fontWeight: 600, color: 'var(--on-dark)', textAlign: 'left' }}>
                Time Slot
              </th>
              {DAYS.map(day => {
                const isToday = day === currentWeekday;
                return (
                  <th
                    key={day}
                    style={{
                      padding: '12px 14px', fontSize: 13, fontWeight: 600,
                      color: 'var(--on-dark)',
                      background: isToday ? 'var(--ink-800)' : 'transparent',
                      borderLeft: isToday ? '3px solid var(--accent)' : '1px solid var(--ink-800)',
                      textAlign: 'center',
                    }}
                  >
                    {day} {isToday ? '(Today)' : ''}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {PERIOD_DEFS.map((periodDef) => (
              <tr key={periodDef.key} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{
                  padding: '12px 14px', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)',
                  background: 'var(--bg)', whiteSpace: 'nowrap',
                }}>
                  {periodDef.label}
                </td>
                {DAYS.map(day => {
                  const cellSlots = slotGrid[day]?.[periodDef.key] || [];
                  const isToday = day === currentWeekday;
                  const hasCellClash = cellSlots.length > 1 || cellSlots.some(s => s.is_clash);

                  return (
                    <td
                      key={day}
                      style={{
                        padding: 6,
                        borderLeft: isToday ? '3px solid var(--accent)' : '1px solid var(--border)',
                        background: hasCellClash ? 'var(--crit-bg)' : isToday ? 'var(--bg)' : 'var(--surface)',
                        verticalAlign: 'top',
                        minHeight: 72,
                      }}
                    >
                      {cellSlots.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {cellSlots.map(slot => {
                            const kindStyle = KIND_COLORS[slot.kind] || KIND_COLORS.lecture;
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                onClick={() => navigate(`/student/courses/${slot.course_id}`)}
                                style={{
                                  textAlign: 'left',
                                  width: '100%',
                                  background: kindStyle.bg,
                                  border: 'none',
                                  borderLeft: `3px solid ${slot.is_clash ? 'var(--crit-fg)' : kindStyle.text}`,
                                  borderRadius: 4,
                                  padding: '6px 8px',
                                  cursor: 'pointer',
                                  fontFamily: 'var(--font-sans)',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <span style={{ fontSize: 12, fontWeight: 800, color: kindStyle.text }}>
                                    {slot.course_short_name || slot.short_name || slot.course_code}
                                  </span>
                                  <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: kindStyle.text }}>
                                    {slot.kind}
                                  </span>
                                </div>
                                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink-900)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${slot.course_name} (${slot.course_code})`}>
                                  {slot.course_name}
                                </div>
                                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                                  {slot.room_name || 'Room 101'} · {slot.teacher_name}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div style={{ minHeight: 52, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 11 }}>
                          —
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
