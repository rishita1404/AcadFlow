import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { X, Pin } from 'lucide-react';
import { getLocalDateStr } from '../utils/format.js';

export const LEVEL_META = {
  0: {
    icon: '',
    label: 'None',
    shortLabel: '',
    rule: '0',
    bg: 'var(--heat-0)',
    fg: 'var(--ink-900)',
    border: 'var(--border)',
  },
  1: {
    icon: '●',
    label: 'Low',
    shortLabel: '● Low',
    rule: 'under 3',
    bg: 'var(--heat-1)',
    fg: 'var(--ink-900)',
    border: 'var(--risk-fg)',
  },
  2: {
    icon: '▲',
    label: 'Medium',
    shortLabel: '▲ Medium',
    rule: '3 to 5',
    bg: 'var(--heat-2)',
    fg: 'var(--on-dark)',
    border: 'var(--crit-fg)',
  },
  3: {
    icon: '◆',
    label: 'High',
    shortLabel: '◆ High',
    rule: '6 or more',
    bg: 'var(--heat-3)',
    fg: 'var(--on-dark)',
    border: 'var(--crit-fg)',
  },
};

export function PressureLegend() {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 14,
        padding: '10px 14px',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-input)',
        marginBottom: 16,
        fontSize: 12,
        color: 'var(--ink-900)',
      }}
      aria-label="Pressure level legend"
    >
      {[0, 1, 2, 3].map(lvl => {
        const meta = LEVEL_META[lvl];
        return (
          <span key={lvl} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              aria-hidden="true"
              style={{
                width: 14,
                height: 14,
                borderRadius: 4,
                background: meta.bg,
                border: `1px solid ${meta.border}`,
                display: 'inline-block',
              }}
            />
            <span style={{ fontWeight: 700 }}>
              {meta.icon ? `${meta.icon} ` : ''}
              {meta.label}
            </span>
          </span>
        );
      })}
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 4 }}>
        <Pin size={12} aria-hidden="true" />
        <span style={{ fontWeight: 600 }}>Must attend</span>
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <span
          aria-hidden="true"
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            border: '1.5px solid var(--accent)',
            display: 'inline-block',
          }}
        />
        <span style={{ fontWeight: 600 }}>Notice deadline</span>
      </span>
    </div>
  );
}

function buildAriaLabel(day) {
  const dt = new Date(`${day.date}T00:00:00`);
  const dateText = dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  const parts = [dateText];
  if (day.day_type === 'holiday') {
    parts.push(day.holiday_label || 'holiday');
  } else if (day.day_type === 'weekend') {
    parts.push('weekend');
  } else {
    const meta = LEVEL_META[day.level] || LEVEL_META[0];
    parts.push(day.level === 0 ? 'no pressure' : `${meta.label.toLowerCase()} pressure`);
  }
  if (day.deadline_count > 0) {
    parts.push(`${day.deadline_count} deadline${day.deadline_count > 1 ? 's' : ''}`);
  }
  if (day.must_attend) {
    parts.push('must attend');
  }
  return parts.join(', ');
}

export function PressureCell({
  day,
  isToday,
  isSelected,
  onSelect,
  buttonRef,
  onKeyDown,
}) {
  const dayNum = parseInt(day.date.split('-')[2], 10);
  const isHoliday = day.day_type === 'holiday';
  const isWeekend = day.day_type === 'weekend';
  const meta = LEVEL_META[day.level] || LEVEL_META[0];

  const bg = isHoliday || isWeekend ? 'var(--bg)' : meta.bg;
  const fg = isHoliday || isWeekend ? 'var(--ink-800)' : meta.fg;
  const borderColor = isHoliday || isWeekend ? 'var(--border)' : meta.border;

  const hasNoticeDeadline = (day.deadlines || []).some(d => d.source === 'notice');
  const assignmentCount = (day.deadlines || []).filter(d => d.source !== 'notice').length;

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={() => onSelect(day)}
      onKeyDown={onKeyDown}
      aria-label={buildAriaLabel(day)}
      aria-pressed={isSelected}
      style={{
        width: '100%',
        minHeight: 88,
        padding: 8,
        borderRadius: 'var(--radius-input)',
        background: bg,
        color: fg,
        border: `1px solid ${borderColor}`,
        outline: isSelected ? '2px solid var(--ink-900)' : 'none',
        outlineOffset: isSelected ? 1 : 0,
        boxShadow: isToday ? '0 0 0 2px var(--accent)' : 'none',
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'stretch',
        textAlign: 'left',
        fontFamily: 'inherit',
        transition: 'transform 0.1s ease',
      }}
    >
      {/* Top row: date + optional Must attend pin */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
        <span
          style={{
            fontSize: 13,
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
            padding: isToday ? '1px 6px' : 0,
            borderRadius: 'var(--radius-pill)',
            background: isToday ? 'var(--accent)' : 'transparent',
            color: isToday ? 'var(--on-dark)' : fg,
          }}
        >
          {dayNum}
        </span>

        {day.must_attend && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              fontSize: 10,
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 'var(--radius-pill)',
              border: `1px solid ${day.level >= 2 ? 'var(--on-dark)' : 'var(--ink-900)'}`,
            }}
          >
            <Pin size={10} aria-hidden="true" />
            Must attend
          </span>
        )}
      </div>

      {/* Middle: Holiday label OR Level icon + short word (never raw score) */}
      <div style={{ marginTop: 4 }}>
        {isHoliday ? (
          <div style={{ fontSize: 11, fontWeight: 600 }}>{day.holiday_label || 'Holiday'}</div>
        ) : !isWeekend && day.level > 0 ? (
          <div style={{ fontSize: 11, fontWeight: 700 }}>{meta.shortLabel}</div>
        ) : null}
      </div>

      {/* Bottom: at most one neutral outline deadline marker */}
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
        {assignmentCount > 0 && (
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              padding: '1px 6px',
              borderRadius: 'var(--radius-pill)',
              border: `1px solid ${day.level >= 2 ? 'var(--on-dark)' : 'var(--border)'}`,
            }}
          >
            {assignmentCount} due
          </span>
        )}
        {hasNoticeDeadline && (
          <span
            style={{
              fontSize: 10,
              fontWeight: 500,
              padding: '1px 6px',
              borderRadius: 'var(--radius-pill)',
              border: `1px dashed ${day.level >= 2 ? 'var(--on-dark)' : 'var(--accent)'}`,
            }}
          >
            Notice
          </span>
        )}
      </div>
    </button>
  );
}

export function PressureDayDrawer({ day, onClose }) {
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (!day) return undefined;
    closeBtnRef.current?.focus();
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [day, onClose]);

  if (!day) return null;

  const dt = new Date(`${day.date}T00:00:00`);
  const formattedDate = dt.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
  const meta = LEVEL_META[day.level] || LEVEL_META[0];
  const levelHeading =
    day.day_type === 'holiday'
      ? day.holiday_label || 'Holiday'
      : day.day_type === 'weekend'
      ? 'Weekend'
      : day.level === 0
      ? 'Clear'
      : `${meta.shortLabel || meta.label} pressure`;

  const classes = day.classes || [];
  const deadlines = day.deadlines || [];
  const breakdown = day.breakdown || [];

  return (
    <aside
      role="dialog"
      aria-label={`Pressure details for ${formattedDate}`}
      style={{
        background: 'var(--surface)',
        borderRadius: 'var(--radius-card)',
        padding: 20,
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow-card)',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 17, fontWeight: 700, color: 'var(--ink-900)', margin: 0 }}>
            {formattedDate} · {levelHeading}
          </h3>
        </div>
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label="Close day details"
          style={{
            background: 'var(--bg)',
            border: '1px solid var(--border)',
            color: 'var(--ink-900)',
            borderRadius: 'var(--radius-pill)',
            width: 30,
            height: 30,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <X size={15} />
        </button>
      </div>

      {/* Breakdown reasons */}
      <div
        style={{
          background: 'var(--bg)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-input)',
          padding: 12,
          fontFamily: 'var(--font-sans)',
        }}
      >
        {breakdown.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--ink-800)' }}>No workload pressure on this day.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {breakdown.map((item, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 8,
                  fontSize: 13,
                  color: 'var(--ink-900)',
                }}
              >
                <span aria-hidden="true" style={{ color: 'var(--accent)', fontWeight: 700 }}>•</span>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Classes & Due today */}
      {classes.length === 0 && deadlines.length === 0 ? (
        <div
          style={{
            padding: 12,
            borderRadius: 'var(--radius-input)',
            border: '1px solid var(--border)',
            fontSize: 13,
            color: 'var(--ink-800)',
          }}
        >
          No classes or deadlines
        </div>
      ) : (
        <>
          <div>
            <h4 style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-900)', margin: '0 0 8px' }}>
              Classes today
            </h4>
            {classes.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--ink-800)' }}>No classes scheduled.</div>
            ) : (
              <div style={{ display: 'grid', gap: 6 }}>
                {classes.map((cls, i) => (
                  <div
                    key={i}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      background: 'var(--bg)',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      fontSize: 12,
                      color: 'var(--ink-900)',
                    }}
                  >
                    <span style={{ fontWeight: 700 }}>{cls.course}</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {cls.start} – {cls.end}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h4 style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-900)', margin: '0 0 8px' }}>
              Due today
            </h4>
            {deadlines.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--ink-800)' }}>No deadlines due today.</div>
            ) : (
              <div style={{ display: 'grid', gap: 6 }}>
                {deadlines.map((dl, i) => (
                  <div
                    key={i}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      padding: '8px 10px',
                      background: 'var(--bg)',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      fontSize: 12,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--ink-900)' }}>
                        {dl.course ? `${dl.course} · ` : ''}
                        {dl.title}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ink-800)', marginTop: 2 }}>
                        Status: {dl.status.replace('_', ' ')}
                      </div>
                    </div>
                    <Link
                      to={dl.source === 'assignment' ? `/student/assignments/${dl.id}` : '/student/tasks'}
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: 'var(--accent)',
                        textDecoration: 'none',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      View task →
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

export default function PressureHeatmap({
  days = [],
  selectedDate,
  onSelectDay,
}) {
  const cellRefs = useRef({});
  const todayStr = getLocalDateStr();

  if (!days || days.length === 0) {
    return null;
  }

  // Sun..Sat grid alignment matching StudentCalendar
  const firstDt = new Date(`${days[0].date}T00:00:00`);
  const startOffset = firstDt.getDay(); // 0=Sun..6=Sat
  const cells = Array(startOffset).fill(null).concat(days);
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  const handleKeyDown = (e, dayIndex) => {
    let nextIdx = null;
    if (e.key === 'ArrowRight') nextIdx = dayIndex + 1;
    else if (e.key === 'ArrowLeft') nextIdx = dayIndex - 1;
    else if (e.key === 'ArrowDown') nextIdx = dayIndex + 7;
    else if (e.key === 'ArrowUp') nextIdx = dayIndex - 7;
    if (nextIdx !== null && nextIdx >= 0 && nextIdx < days.length) {
      e.preventDefault();
      const targetDate = days[nextIdx].date;
      cellRefs.current[targetDate]?.focus();
    }
  };

  return (
    <div
      role="grid"
      aria-label="Academic pressure heatmap"
      style={{
        background: 'var(--surface)',
        borderRadius: 'var(--radius-card)',
        padding: 16,
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div
        role="row"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
          gap: 6,
          marginBottom: 8,
        }}
      >
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(name => (
          <div
            key={name}
            role="columnheader"
            style={{
              textAlign: 'center',
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--ink-900)',
              padding: '4px 0',
            }}
          >
            {name}
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gap: 6 }}>
        {weeks.map((week, wIdx) => (
          <div
            key={wIdx}
            role="row"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: 6,
            }}
          >
            {week.map((day, cIdx) => {
              if (!day) {
                return (
                  <div
                    key={`empty-${wIdx}-${cIdx}`}
                    role="gridcell"
                    aria-hidden="true"
                    style={{
                      minHeight: 88,
                      background: 'var(--bg)',
                      borderRadius: 'var(--radius-input)',
                      opacity: 0.45,
                    }}
                  />
                );
              }
              const dayIdx = days.findIndex(d => d.date === day.date);
              return (
                <div key={day.date} role="gridcell">
                  <PressureCell
                    day={day}
                    isToday={day.date === todayStr}
                    isSelected={selectedDate === day.date}
                    onSelect={onSelectDay}
                    buttonRef={el => {
                      if (el) cellRefs.current[day.date] = el;
                    }}
                    onKeyDown={e => handleKeyDown(e, dayIdx)}
                  />
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
