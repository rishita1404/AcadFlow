import { useState, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { deadlineApi } from '../api/endpoints.js';
import { LoadingScreen, ErrorMsg } from './DashboardPage.jsx';
import PressureHeatmap, {
  PressureLegend,
  PressureDayDrawer,
} from '../components/PressureHeatmap.jsx';

const TODAY = new Date();
const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];

export default function PressurePage() {
  const [year, setYear] = useState(TODAY.getFullYear());
  const [month, setMonth] = useState(TODAY.getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState(null);
  const lastTriggerRef = useRef(null);

  const monthStr = `${year}-${String(month).padStart(2, '0')}`;

  const { data, isLoading, error } = useQuery({
    queryKey: ['forecast', monthStr],
    queryFn: () => deadlineApi.getForecast(monthStr).then(r => r.data),
  });

  const prevMonth = () => {
    setSelectedDate(null);
    if (month === 1) { setMonth(12); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  };
  const nextMonth = () => {
    setSelectedDate(null);
    if (month === 12) { setMonth(1); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  };

  const days = data?.days || [];
  const summary = data?.summary;
  const selectedDay = days.find(d => d.date === selectedDate) || null;

  const handleSelectDay = (day) => {
    lastTriggerRef.current = document.activeElement;
    setSelectedDate(day.date);
  };

  const handleCloseDrawer = () => {
    setSelectedDate(null);
    setTimeout(() => lastTriggerRef.current?.focus?.(), 0);
  };

  const formatShortRange = (start, end) => {
    if (!start || !end) return '—';
    const s = new Date(`${start}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const e = new Date(`${end}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return `${s} – ${e}`;
  };

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', paddingBottom: 40 }}>
      <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 28, fontWeight: 600, color: 'var(--ink-900)', margin: 0 }}>
        Academic Pressure Forecast
      </h1>
      <p style={{ color: 'var(--ink-800)', marginBottom: 20, fontSize: 14, marginTop: 4 }}>
        Plan your week ahead using upcoming deadlines, exam dates, and attendance priorities.
      </p>

      {/* Month navigation */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
        <button type="button" onClick={prevMonth} style={navBtn}>
          <ArrowLeft size={14} style={{ marginRight: 4 }} /> Prev
        </button>
        <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 20, fontWeight: 600, minWidth: 180, textAlign: 'center', color: 'var(--ink-900)', margin: 0 }}>
          {MONTH_NAMES[month - 1]} {year}
        </h2>
        <button type="button" onClick={nextMonth} style={navBtn}>
          Next <ArrowRight size={14} style={{ marginLeft: 4 }} />
        </button>
      </div>

      {isLoading && <LoadingScreen msg="Computing pressure forecast…" />}
      {error && <ErrorMsg msg={error?.response?.data?.detail || error.message} />}

      {/* 3-Stat Summary Strip */}
      {summary && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 16 }}>
          <div style={statCard}>
            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>
              {summary.deadline_count}
            </div>
            <div style={statLabel}>Deadlines this month</div>
          </div>

          <div style={statCard}>
            <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>
              {formatShortRange(summary.heaviest_week?.start, summary.heaviest_week?.end)}
            </div>
            <div style={statLabel}>Heaviest week</div>
          </div>

          <div style={statCard}>
            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>
              {summary.must_attend_days?.length || 0}
            </div>
            <div style={statLabel}>Must-attend days</div>
            {summary.must_attend_days?.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {summary.must_attend_days.map(dateStr => {
                  const lbl = new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => {
                        lastTriggerRef.current = document.activeElement;
                        setSelectedDate(dateStr);
                      }}
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-pill)',
                        background: selectedDate === dateStr ? 'var(--accent)' : 'var(--bg)',
                        color: selectedDate === dateStr ? 'var(--on-dark)' : 'var(--ink-900)',
                        border: '1px solid var(--border)',
                        cursor: 'pointer',
                      }}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Legend directly under header/summary */}
      <PressureLegend />

      {/* Heatmap + Receipt Drawer */}
      {days.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: selectedDay ? '2fr 1fr' : '1fr',
            gap: 20,
            alignItems: 'start',
          }}
        >
          <PressureHeatmap
            days={days}
            selectedDate={selectedDate}
            onSelectDay={handleSelectDay}
          />
          {selectedDay && (
            <PressureDayDrawer day={selectedDay} onClose={handleCloseDrawer} />
          )}
        </div>
      )}
    </div>
  );
}

const statCard = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-card)',
  padding: '14px 18px',
  boxShadow: 'var(--shadow-card)',
};

const statLabel = {
  fontSize: 11,
  color: 'var(--ink-800)',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  marginTop: 4,
};

const navBtn = {
  background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--ink-900)',
  borderRadius: 'var(--radius-pill)', padding: '8px 16px', cursor: 'pointer', fontSize: 13, fontWeight: 600,
  display: 'inline-flex', alignItems: 'center',
};
