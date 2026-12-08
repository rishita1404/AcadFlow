/**
 * Non-interactive synthetic UI previews for the static landing page.
 * All visuals are marked aria-hidden="true" in LandingPage.jsx.
 */

export function HeroIsometricScene() {
  return (
    <div className="iso-stage" aria-hidden="true">
      <div className="iso-world">
        {/* Tilted weekly timetable plane */}
        <div className="iso-timetable-plane">
          <div className="iso-plane-title">Semester 5 · Weekly Timetable (v3)</div>
          <div className="iso-grid">
            <div className="iso-cell"><strong>Mon 09:00</strong><div>CS501 · R101</div></div>
            <div className="iso-cell"><strong>Tue 09:00</strong><div>CS502 · R102</div></div>
            <div className="iso-cell-lifted">
              <div>Overlap · Wed 10:00</div>
              <div>CS501 / CS503 · R204</div>
            </div>
            <div className="iso-cell"><strong>Thu 10:00</strong><div>CS504 · Lab 1</div></div>
            <div className="iso-cell"><strong>Mon 11:15</strong><div>CS503 · R103</div></div>
            <div className="iso-cell"><strong>Tue 11:15</strong><div>CS505 · R104</div></div>
            <div className="iso-cell"><strong>Wed 11:15</strong><div>CS502 · R102</div></div>
            <div className="iso-cell"><strong>Fri 11:15</strong><div>CS501 · R101</div></div>
          </div>
        </div>

        <div className="iso-connector" />

        {/* Floating notice card */}
        <div className="iso-notice-float">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
              NOTICE · TIMETABLE
            </span>
            <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 'var(--radius-pill)', background: 'var(--risk-bg)', color: 'var(--risk-fg)' }}>
              Advisory
            </span>
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 4 }}>
            Wednesday Room 204 slot adjusted
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Delivered to resolved recipients:</div>
          <div className="iso-chips-row">
            <span className="iso-chip">CSE, Sem 5, Section B</span>
            <span className="iso-chip">Mentors</span>
            <span className="iso-chip">Dean</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SceneTargetedNotices() {
  return (
    <div className="scene-frame" aria-hidden="true">
      <div className="scene-card scene-tilt-left">
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8 }}>
          Audience Filter Snapshot
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          <span className="iso-chip">Dept: CSE</span>
          <span className="iso-chip">Semester 5</span>
          <span className="iso-chip">My Mentees</span>
          <span className="iso-chip" style={{ background: 'var(--risk-bg)', color: 'var(--risk-fg)' }}>Needs support</span>
        </div>
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
          <span>Resolved at send time: <strong style={{ color: 'var(--ink-900)' }}>24 recipients</strong></span>
          <span style={{ color: 'var(--ok-fg)', fontWeight: 700 }}>18 read</span>
        </div>
      </div>
    </div>
  );
}

export function SceneTimetableVersions() {
  return (
    <div className="scene-frame" aria-hidden="true">
      <div className="scene-stack">
        <div className="scene-stack-layer" style={{ transform: 'translateZ(-24px) translate(16px, 16px)', background: 'var(--bg)' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>v1 · Initial Draft</span>
        </div>
        <div className="scene-stack-layer" style={{ transform: 'translateZ(-12px) translate(8px, 8px)', background: 'var(--bg)' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>v2 · Room Update</span>
        </div>
        <div className="scene-stack-layer" style={{ transform: 'translateZ(0)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ fontSize: 13, color: 'var(--ink-900)' }}>v3 · Published Schedule</strong>
            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 'var(--radius-pill)', background: 'var(--watch-bg)', color: 'var(--watch-fg)' }}>
              1 warning
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
            Faculty overlap flagged on Wed P3 — publish remains non-blocking with diff notification.
          </div>
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
            Diff: +1 slot moved · 42 affected students notified
          </div>
        </div>
      </div>
    </div>
  );
}

export function SceneAttendanceSupport() {
  return (
    <div className="scene-frame" aria-hidden="true">
      <div className="scene-card scene-tilt-left">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)' }}>CS501 · Data Structures</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>76.0%</div>
          </div>
          <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 'var(--radius-pill)', background: 'var(--ok-bg)', color: 'var(--ok-fg)' }}>
            On track
          </span>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text)', marginBottom: 10 }}>
          Attended <strong>38 of 50</strong> held: 36 present + 2 ML
        </div>
        <div style={{ height: 8, borderRadius: 4, background: 'var(--border)', overflow: 'hidden', marginBottom: 10 }}>
          <div style={{ width: '76%', height: '100%', background: 'var(--ok-bg)' }} />
        </div>
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, fontSize: 11, color: 'var(--text-muted)' }}>
          Your cushion: <strong style={{ color: 'var(--ink-900)' }}>5 classes</strong> · DL and ML count as present only when marked absent.
        </div>
      </div>
    </div>
  );
}

export function SceneLeaveCalendar() {
  const days = ['16', '17', '18', '19', '20', '21'];
  return (
    <div className="scene-frame" aria-hidden="true">
      <div className="scene-card scene-tilt-right">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, fontSize: 12 }}>
          <strong style={{ color: 'var(--ink-900)' }}>November · Lecture Leave Marks</strong>
          <span style={{ color: 'var(--ok-fg)', fontWeight: 700 }}>Approved</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 10 }}>
          {days.map((d) => (
            <div key={d} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, padding: '6px 8px', fontSize: 11 }}>
              <div style={{ fontWeight: 700, color: 'var(--ink-900)' }}>{d} Nov</div>
              {d === '18' && <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent)' }}>DL · L2, L3</span>}
              {d === '20' && <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--risk-fg)' }}>ML · Full day</span>}
              {d !== '18' && d !== '20' && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>2/2 present</span>}
            </div>
          ))}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          Approved duty and medical leaves mark covered absent lectures automatically.
        </div>
      </div>
    </div>
  );
}

export function SceneDeanViews() {
  const bars = [
    { w: 'W5', h: 48, label: 'On track' },
    { w: 'W6', h: 56, label: 'Watch' },
    { w: 'W7', h: 68, label: 'Needs support' },
    { w: 'W8', h: 62, label: 'Recovered' },
  ];
  return (
    <div className="scene-frame" aria-hidden="true">
      <div className="scene-card scene-tilt-left">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, fontSize: 12 }}>
          <strong style={{ color: 'var(--ink-900)' }}>CSE Department · 8-Week Trends</strong>
          <span style={{ color: 'var(--accent)', fontWeight: 600 }}>Excel Export</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 84, paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
          {bars.map((b) => (
            <div key={b.w} style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ height: b.h, background: b.w === 'W7' ? 'var(--risk-fg)' : 'var(--accent)', borderRadius: '4px 4px 0 0' }} />
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>{b.w}</div>
            </div>
          ))}
        </div>
        <div style={{ paddingTop: 8, fontSize: 11, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
          <span>Hotspot: <strong style={{ color: 'var(--ink-900)' }}>CS501 (Sec A)</strong></span>
          <span>Condonation floor: 65%</span>
        </div>
      </div>
    </div>
  );
}

export function SceneAdminConsole() {
  return (
    <div className="scene-frame" aria-hidden="true">
      <div className="scene-card scene-tilt-right">
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 10 }}>
          Risk Weights &amp; Audit Governance
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10, fontSize: 11 }}>
          <div style={{ background: 'var(--bg)', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)' }}>Margin: <strong>50%</strong></div>
          <div style={{ background: 'var(--bg)', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)' }}>Trend: <strong>20%</strong></div>
          <div style={{ background: 'var(--bg)', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)' }}>Deadlines: <strong>20%</strong></div>
          <div style={{ background: 'var(--bg)', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)' }}>Missed: <strong>10%</strong></div>
        </div>
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
          AUDIT · DEAN_RECORD_VIEW · recorded
        </div>
      </div>
    </div>
  );
}
