export function CardTargetedNotices() {
  return (
    <div className="cf-card-inner">
      <div className="cf-card-kicker">01 · Targeted Notices</div>
      <div className="cf-card-title">Practical Lab Record Submission</div>
      <div className="cf-chip-row">
        <span className="cf-chip">CSE</span>
        <span className="cf-chip">Sem 5</span>
        <span className="cf-chip">Section A</span>
      </div>
      <p className="cf-card-body">
        Submit the signed Operating Systems lab file at Lab 201 before Friday 17:00. Bring printed observation sheets.
      </p>
      <div className="cf-hairline" />
      <div className="cf-card-meta">
        <span>24 recipients, 18 read</span>
        <span>12 marked done</span>
      </div>
    </div>
  );
}

export function CardTimetable() {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const slots = [
    ['CS501 · 101', 'CS502 · 101', 'CS503 · Lab', 'CS504 · 102', 'CS501 · 101', 'CS502 · Tut'],
    ['CS502 · 101', 'CS504 · Lab', 'CS505 · 301', 'CS503 · Conflict', 'CS503 · 101', 'CS504 · Tut'],
  ];
  return (
    <div className="cf-card-inner">
      <div className="cf-card-kicker">02 · Timetable</div>
      <div className="cf-card-title">Autumn 2026 Weekly Schedule</div>
      <div className="cf-tt-grid">
        {days.map((d) => (
          <div key={d} className="cf-tt-head">{d}</div>
        ))}
        {slots.flat().map((label, idx) => {
          const isClash = label.includes('Conflict');
          return (
            <div key={idx} className={isClash ? 'cf-tt-cell cf-tt-clash' : 'cf-tt-cell'}>
              {label}
            </div>
          );
        })}
      </div>
      <div className="cf-hairline" />
      <div className="cf-card-meta">
        <span>v3 published, 1 warning</span>
        <span>Advisory clash check</span>
      </div>
    </div>
  );
}

export function CardAttendanceSupport() {
  return (
    <div className="cf-card-inner">
      <div className="cf-card-kicker">03 · Attendance Support</div>
      <div className="cf-card-title">CS501 · Data Structures</div>
      <div className="cf-stat-line">Attended 38 of 50 held: 36 present + 2 ML</div>
      <div className="cf-progress-track">
        <div className="cf-progress-fill" style={{ width: '76%' }} />
      </div>
      <div className="cf-card-meta">
        <span>76.0% effective</span>
        <span>75.0% threshold</span>
      </div>
      <div className="cf-hairline" />
      <p className="cf-card-body">
        Your cushion: 2 classes kept in reserve for illness and emergencies. Approved DL and ML count as present only on absent sessions.
      </p>
    </div>
  );
}

export function CardLeaveCalendar() {
  const days = [
    { d: '10', mark: 'P' },
    { d: '11', mark: 'P' },
    { d: '12', mark: 'DL · L1, L3', tone: 'dl' },
    { d: '13', mark: 'P' },
    { d: '14', mark: 'P' },
    { d: '19', mark: 'P' },
    { d: '20', mark: 'A' },
    { d: '21', mark: 'ML · Full day', tone: 'ml' },
    { d: '22', mark: 'P' },
    { d: '23', mark: 'P' },
  ];
  return (
    <div className="cf-card-inner">
      <div className="cf-card-kicker">04 · Leave &amp; Duty Leave</div>
      <div className="cf-card-title">October Attendance Calendar</div>
      <div className="cf-cal-grid">
        {days.map((item) => (
          <div
            key={item.d}
            className={`cf-cal-day ${item.tone ? `cf-cal-${item.tone}` : ''}`}
          >
            <div className="cf-cal-num">{item.d}</div>
            <div className="cf-cal-mark">{item.mark}</div>
          </div>
        ))}
      </div>
      <div className="cf-hairline" />
      <div className="cf-card-meta">
        <span>Inter-College Hackathon · DL Approved</span>
        <span>Lectures 1, 3</span>
      </div>
    </div>
  );
}

export function CardCircularsDean() {
  const rows = [
    { num: 'CSE/2026/014', title: 'End-Semester Lab Exam Dates', status: '34 / 40 read' },
    { num: 'ECE/2026/009', title: 'VLSI Design Guest Lecture', status: '29 / 40 read' },
    { num: 'ME/2026/004', title: 'Workshop Safety Directive', status: '38 / 40 read' },
  ];
  return (
    <div className="cf-card-inner">
      <div className="cf-card-kicker">05 · Circulars &amp; Dean Views</div>
      <div className="cf-card-title">Department Circular Register</div>
      <div className="cf-table">
        {rows.map((r) => (
          <div key={r.num} className="cf-table-row">
            <span className="cf-mono-id">{r.num}</span>
            <span className="cf-row-title">{r.title}</span>
            <span className="cf-row-meta">{r.status}</span>
          </div>
        ))}
      </div>
      <div className="cf-hairline" />
      <div className="cf-card-meta">
        <span>8-week trend: Safe 68% · Watch 19%</span>
        <span>At risk 13%</span>
      </div>
    </div>
  );
}

export function CardAdminConsole() {
  const users = [
    { name: 'Amara Osei', role: 'Student', dept: 'CSE', status: 'Active' },
    { name: 'Dr. Priya Nair', role: 'Faculty', dept: 'CSE', status: 'Active' },
    { name: 'Prof. ECE Dean', role: 'Dean', dept: 'ECE', status: 'Active' },
  ];
  return (
    <div className="cf-card-inner">
      <div className="cf-card-kicker">06 · Admin Console</div>
      <div className="cf-card-title">User &amp; Role Directory</div>
      <div className="cf-chip-row">
        <span className="cf-chip">Role: All</span>
        <span className="cf-chip">Dept: CSE, ECE, ME</span>
        <span className="cf-chip">Status: Active</span>
      </div>
      <div className="cf-table">
        {users.map((u) => (
          <div key={u.name} className="cf-table-row">
            <span className="cf-row-title">{u.name}</span>
            <span>{u.role}</span>
            <span>{u.dept}</span>
            <span className="cf-row-meta">{u.status}</span>
          </div>
        ))}
      </div>
      <div className="cf-hairline" />
      <div className="cf-card-meta">
        <span>133 accounts · Audit log immutable</span>
        <span>Policy v3</span>
      </div>
    </div>
  );
}

export const FEATURE_CARDS = [
  CardTargetedNotices,
  CardTimetable,
  CardAttendanceSupport,
  CardLeaveCalendar,
  CardCircularsDean,
  CardAdminConsole,
];
