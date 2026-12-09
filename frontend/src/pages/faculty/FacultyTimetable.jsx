import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { timetableApi } from '../../api/endpoints.js';
import { Link } from 'react-router-dom';
import useIsMobile from '../../hooks/useIsMobile.js';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useAuth } from '../../app/AuthContext.jsx';
import { AlertTriangle, Clock, RefreshCw } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIODS = ['P1 (09:00 - 10:00)', 'P2 (10:00 - 11:00)', 'P3 (11:15 - 12:15)', 'P4 (12:15 - 13:15)', 'P5 (14:00 - 15:00)', 'P6 (15:00 - 16:00)'];
const PERIOD_KEYS = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];

const KIND_COLORS = {
  lecture: { bg: 'var(--bg)', text: 'var(--accent)', border: 'var(--border)' },
  lab: { bg: 'var(--watch-bg)', text: 'var(--watch-fg)', border: 'var(--sand)' },
  tutorial: { bg: 'var(--risk-bg)', text: 'var(--risk-fg)', border: 'var(--sand)' },
};

export default function FacultyTimetable() {
  const { activeRole } = useAuth();
  const isCoordinator = activeRole === 'coordinator' || activeRole === 'admin';

  const { data: slots = [], isLoading, refetch } = useQuery({
    queryKey: ['faculty-timetable'],
    queryFn: () => timetableApi.getMyTimetable().then(r => r.data || []),
  });

  const todayIndex = new Date().getDay(); // 0=Sun, 1=Mon ... 6=Sat
  const currentWeekdayIdx = todayIndex > 0 && todayIndex <= 6 ? todayIndex - 1 : null;
  const isMobile = useIsMobile();
  const [selectedDayIdx, setSelectedDayIdx] = useState(() => currentWeekdayIdx ?? 0);

  if (isLoading) {
    return (
      <div style={{ maxWidth: 1440, margin: '0 auto' }}>
        <Skeleton height={100} style={{ marginBottom: 20 }} />
        <Skeleton height={400} />
      </div>
    );
  }

  // Group slots by day (0..5) and period (P1..P6)
  const slotGrid = {};
  DAYS.forEach((_, dayIdx) => {
    slotGrid[dayIdx] = {};
    PERIOD_KEYS.forEach(p => {
      slotGrid[dayIdx][p] = [];
    });
  });

  slots.forEach(s => {
    const day = s.day ?? 0;
    const period = s.period_label || 'P1';
    if (slotGrid[day] && slotGrid[day][period]) {
      slotGrid[day][period].push(s);
    }
  });

  const hasClashes = slots.some((s, idx) =>
    slots.some((other, oIdx) => idx !== oIdx && s.day === other.day && s.period_label === other.period_label)
  );

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
          <div>
            <h1 className="mob-reg-title">{isCoordinator ? 'Timetable Grid' : 'Teaching Schedule'}</h1>
            <div className="mob-reg-sub">Weekly classes &amp; rooms</div>
          </div>
          <button type="button" onClick={() => refetch()} className="mob-btn-secondary" style={{ minHeight: 40, padding: '0 12px', flexShrink: 0 }}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {hasClashes && (
          <div className="mob-action-card" style={{ borderColor: 'var(--crit-fg)', color: 'var(--crit-fg)', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600 }}>
            <AlertTriangle size={16} /> Schedule clashes detected.
          </div>
        )}

        <div className="mob-segmented" role="tablist" aria-label="Select weekday" style={{ marginTop: 8 }}>
          {DAYS.map((day, idx) => {
            const isToday = idx === currentWeekdayIdx;
            return (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={selectedDayIdx === idx}
                className={`mob-seg-btn ${selectedDayIdx === idx ? 'is-active' : ''}`}
                onClick={() => setSelectedDayIdx(idx)}
              >
                {day.slice(0, 3)}{isToday ? ' (Today)' : ''}
              </button>
            );
          })}
        </div>

        <div className="mob-reg-list">
          {PERIOD_KEYS.map((pKey, pIdx) => {
            const cellSlots = slotGrid[selectedDayIdx]?.[pKey] || [];
            const timeLabel = PERIODS[pIdx].replace(/^P\d+\s*\((.*)\)$/, '$1');
            if (cellSlots.length === 0) {
              return (
                <div key={pKey} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)' }}>
                  <span style={{ fontSize: 14, fontFamily: 'var(--font-mono)' }}>{pKey} · {timeLabel}</span>
                  <span style={{ fontSize: 14 }}>Free</span>
                </div>
              );
            }
            return cellSlots.map((slot, sIdx) => (
              <div key={slot.id || sIdx} className={`mob-reg-row ${selectedDayIdx === currentWeekdayIdx ? 'is-highlight' : ''}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>
                    {slot.course_code || slot.course_short_name} · {slot.course_name}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent)', flexShrink: 0 }}>
                    {slot.kind || 'lecture'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: 'var(--text-muted)', marginTop: 4 }}>
                  <Clock size={14} /> {timeLabel} · {slot.room_name || 'Room 101'}{slot.section ? ` · Sec ${slot.section}` : ''}
                </div>
              </div>
            ));
          })}
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 40, color: 'var(--text)' }}>
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>
          {isCoordinator ? (
            <>
              <Link to="/coordinator/summary" style={{ color: 'var(--accent)', textDecoration: 'none' }}>Summary</Link>
              {' '}/ <Link to="/coordinator/timetable" style={{ color: 'var(--accent)', textDecoration: 'none' }}>Timetable Manager</Link>
              {' '}/ Grid Editor
            </>
          ) : (
            <>
              <Link to="/faculty/home" style={{ color: 'var(--accent)', textDecoration: 'none' }}>Home</Link>
              {' '}/ Teaching Schedule
            </>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 700, color: 'var(--ink-900)', margin: 0 }}>
              {isCoordinator ? 'Department Timetable Grid Editor' : 'My Weekly Teaching Schedule'}
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>
              {isCoordinator
                ? 'Department-wide schedule grid across CSE AI sections (A-E) and faculty · Real-time clash detection.'
                : 'Consolidated timetable across all assigned courses and lab sections · Real-time schedule sync.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {isCoordinator && (
              <Link to="/coordinator/timetable" style={{ textDecoration: 'none' }}>
                <Button variant="secondary" size="sm">← Back to Manager</Button>
              </Link>
            )}
            <Button variant="secondary" size="sm" onClick={() => refetch()}>
              ↻ Refresh Schedule
            </Button>
            {hasClashes && (
              <div style={{
                background: 'var(--crit-bg)', border: '1px solid var(--crit-fg)', color: 'var(--crit-fg)',
                padding: '6px 14px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 700,
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                🚨 Schedule Clashes Detected
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Timetable Weekly Grid */}
      <div style={{
        background: 'var(--surface)', borderRadius: 'var(--radius-card)', border: '1px solid var(--border)', overflow: 'hidden',
        boxShadow: 'var(--shadow-card)',
      }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: 960 }}>
            <thead>
              <tr style={{ background: 'var(--ink-900)', color: 'var(--on-dark)' }}>
                <th style={{ padding: '12px 16px', fontSize: 13, fontWeight: 600, width: 140 }}>Day / Period</th>
                {PERIODS.map(p => (
                  <th key={p} style={{ padding: '12px 14px', fontSize: 12, fontWeight: 600 }}>{p}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAYS.map((dayName, dayIdx) => {
                const isToday = dayIdx === currentWeekdayIdx;
                return (
                  <tr key={dayName} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{
                      padding: '12px 16px', fontWeight: 700, fontSize: 14, color: isToday ? 'var(--accent)' : 'var(--ink-900)',
                      background: isToday ? 'var(--bg)' : 'var(--surface)',
                      borderRight: '1px solid var(--border)',
                      borderLeft: isToday ? '3px solid var(--accent)' : 'none',
                    }}>
                      {dayName} {isToday ? '(Today)' : ''}
                    </td>
                    {PERIOD_KEYS.map(periodKey => {
                      const cellSlots = slotGrid[dayIdx]?.[periodKey] || [];
                      const isClash = cellSlots.length > 1 || cellSlots.some(s => s.is_clash);

                      return (
                        <td
                          key={periodKey}
                          style={{
                            padding: 8, verticalAlign: 'top', borderRight: '1px solid var(--border)',
                            background: isClash ? 'var(--crit-bg)' : cellSlots.length > 0 ? (isToday ? 'var(--bg)' : 'var(--surface)') : 'var(--bg)',
                            minWidth: 140,
                          }}
                        >
                          {cellSlots.length === 0 ? (
                            <div style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center', padding: '14px 0' }}>
                              —
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {isClash && (
                                <div style={{
                                  background: 'var(--crit-bg)', border: '1px solid var(--crit-fg)', color: 'var(--crit-fg)',
                                  fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 'var(--radius-pill)',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                                  textAlign: 'center', textTransform: 'uppercase',
                                }}>
                                  <AlertTriangle size={12} /> Conflict ({cellSlots.length} Classes)
                                </div>
                              )}
                              {cellSlots.map((s, sIdx) => {
                                const style = KIND_COLORS[s.kind] || KIND_COLORS.lecture;
                                return (
                                  <div
                                    key={s.id || sIdx}
                                    style={{
                                      background: style.bg, borderLeft: `3px solid ${style.text}`,
                                      borderRadius: 4, padding: '6px 8px',
                                    }}
                                  >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                      <span style={{ fontSize: 13, fontWeight: 800, color: style.text }}>
                                        {s.course_short_name || s.short_name || s.course_code || 'COURSE'}
                                      </span>
                                      <span style={{ fontSize: 10, color: style.text, textTransform: 'uppercase', fontWeight: 700 }}>
                                        {s.kind || 'lecture'}
                                      </span>
                                    </div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink-900)', marginTop: 2 }} title={`${s.course_name} (${s.course_code})`}>
                                      {s.course_name} <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>({s.course_code})</span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                                      <span>Sec: {s.section || 'A'}</span>
                                      <span>📍 {s.room_name || 'Room 101'}</span>
                                    </div>
                                    {s.is_clash && (
                                      <div style={{
                                        display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4,
                                        fontSize: 10, fontWeight: 700, color: 'var(--crit-fg)',
                                      }}>
                                        <AlertTriangle size={11} /> Overlapping class
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
