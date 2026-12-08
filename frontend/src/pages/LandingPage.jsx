import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FEATURE_CARDS } from '../features/landing/LandingCards.jsx';
import '../features/landing/landing.css';

const FEATURES = [
  {
    num: '01 / 06',
    title: 'Targeted notices',
    desc: 'Compose notices with audience filters by department, semester, course, or mentoring group. Track who has read or completed each announcement.',
    does: [
      'Filter recipients by department, batch, or course',
      'Track delivery and read receipts per recipient',
      'Extract assignment dates into reminders on opt-in',
    ],
    usedBy: 'Faculty, Coordinators, Deans',
  },
  {
    num: '02 / 06',
    title: 'Timetable that warns and never blocks',
    desc: 'Maintain versioned schedules with room and instructor clash checks. Surface advisory warnings clearly while still letting coordinators publish.',
    does: [
      'Compare draft and published schedule versions',
      'Flag room and faculty clashes as advisory warnings',
      'Notify affected students and faculty on publish',
    ],
    usedBy: 'Coordinators, Students, Faculty',
  },
  {
    num: '03 / 06',
    title: 'Attendance support',
    desc: 'Compute how many classes remain in reserve before falling below 75%. Approved DL and ML count as present only when marked absent.',
    does: [
      'Show attended, held, and remaining reserve cushion',
      'Simulate planned absences before submitting leave',
      'Flag early attendance drops in mentor dashboards',
    ],
    usedBy: 'Students, Mentors, Faculty',
  },
  {
    num: '04 / 06',
    title: 'Leave and duty leave',
    desc: 'Submit full-day or lecture-specific duty and medical leaves with event details. Approved leaves appear directly on the attendance calendar.',
    does: [
      'Apply for full-day or specific lecture numbers',
      'Attach event, club, duty role, or medical notes',
      'Route decisions through assigned mentor inboxes',
    ],
    usedBy: 'Students, Mentors, Deans',
  },
  {
    num: '05 / 06',
    title: 'Department circulars and dean views',
    desc: 'Publish sequentially numbered official circulars scoped by department. Review 8-week risk band trends and condonation queues in one register.',
    does: [
      'Auto-number circulars sequentially per department',
      'Maintain revision history and read counts',
      'Review 8-week department risk trends and exports',
    ],
    usedBy: 'Deans, Coordinators, Admin',
  },
  {
    num: '06 / 06',
    title: 'Admin console',
    desc: 'Manage users, department assignments, risk engine weights, and institutional policies. Inspect every change in the immutable audit log.',
    does: [
      'Create accounts with one-time temporary passwords',
      'Preview policy and threshold impact before saving',
      'Verify database, Redis, and worker health status',
    ],
    usedBy: 'System Administrators',
  },
];

const ROLES_TABLE = [
  {
    role: 'Student',
    does: 'Track attendance cushion · Apply for DL/ML · Read department circulars',
    starts: '/student/home',
  },
  {
    role: 'Faculty',
    does: 'Mark session attendance · Review mentee leave inbox · Send scoped notices',
    starts: '/faculty/home',
  },
  {
    role: 'Dean',
    does: 'Monitor 8-week trends · Decide condonations · Issue department circulars',
    starts: '/coordinator/summary',
  },
  {
    role: 'Admin',
    does: 'Manage users and CSV imports · Calibrate risk policies · Inspect audit log',
    starts: '/admin',
  },
];

function getCardPos(cardIdx, activeIndex) {
  if (activeIndex === -1) return `hero-${cardIdx}`;
  if (activeIndex >= FEATURES.length) return 'hidden';
  const diff = cardIdx - activeIndex;
  if (diff === 0) return '0';
  if (diff === -1) return '-1';
  if (diff === 1) return '1';
  if (diff === -2) return '-2';
  if (diff === 2) return '2';
  return 'hidden';
}

export default function LandingPage() {
  // -1 = hero, 0..5 = feature 01..06, 6 = final roles screen
  const [activeIndex, setActiveIndex] = useState(-1);
  const triggerRefs = useRef([]);

  useEffect(() => {
    document.title = 'AcadFlow: Unified Academic Platform';
    if (typeof window.IntersectionObserver !== 'function') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute('data-trigger-idx'));
            if (!Number.isNaN(idx)) {
              setActiveIndex(idx);
            }
          }
        }
      },
      { threshold: 0.05, rootMargin: '-18% 0px -18% 0px' }
    );

    triggerRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const scrollToTrigger = (idx) => {
    const el = triggerRefs.current[idx + 1]; // offset by 1 since hero is index 0
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setActiveIndex(idx);
  };

  return (
    <div className="landing-root">
      <a href="#main-content" className="landing-skip">
        Skip to main content
      </a>

      <header className="landing-header">
        <div className="landing-header-inner">
          <Link to="/" className="landing-logo">
            AcadFlow
          </Link>
          <nav className="landing-nav" aria-label="Landing navigation">
            <a href="#features" className="landing-nav-link">Features</a>
            <a href="#roles" className="landing-nav-link">Roles</a>
            <Link to="/login" className="landing-signin-btn">
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        {/* Left Vertical Progress Rail */}
        <nav
          className={`landing-rail ${activeIndex === -1 ? 'is-light' : ''} ${activeIndex >= FEATURES.length ? 'is-hidden' : ''}`}
          aria-label="Feature progress"
        >
          {FEATURES.map((f, idx) => (
            <button
              key={f.num}
              type="button"
              className={`landing-rail-tick ${activeIndex === idx ? 'is-active' : ''}`}
              aria-current={activeIndex === idx ? 'step' : undefined}
              aria-label={`Jump to feature 0${idx + 1}: ${f.title}`}
              onClick={() => scrollToTrigger(idx)}
            >
              {`0${idx + 1}`}
            </button>
          ))}
        </nav>

        <div id="features" className="landing-scroll-wrap">
          {/* Sticky 100vh Stage: light on hero (-1), dark navy on features (0..5) */}
          <div className={`landing-sticky-stage ${activeIndex === -1 ? 'is-hero-light' : ''}`}>
            <div className="landing-stage-inner">
              <div className={`landing-hero-grid ${activeIndex === -1 ? 'is-active' : 'is-hidden'}`}>
                {/* Hero Left Copy */}
                <div className="landing-hero-copy">
                  <div className="landing-eyebrow">Unified academic platform</div>
                  <h1 className="landing-h1">
                    Reach the right people.
                    <br />
                    Publish without clashes.
                    <br />
                    Support students early.
                  </h1>
                  <p className="landing-subline">
                    One workspace for attendance cushions, versioned timetables, targeted notices, leave approvals, and department circulars.
                  </p>
                  <div className="landing-hero-actions">
                    <Link to="/login" className="landing-signin-btn">
                      Sign in
                    </Link>
                    <span className="landing-scroll-cue">Scroll to explore</span>
                  </div>
                </div>

                {/* Fresh Light Hero Workspace Panel (replaces coverflow deck on screen 1) */}
                <div className="landing-hero-panel" aria-hidden="true">
                  <div className="hero-panel-head">
                    <span className="hero-panel-kicker">Term Overview · Autumn 2026</span>
                    <span className="hero-panel-pill">3 Departments</span>
                  </div>
                  <div className="hero-panel-metrics">
                    <div className="hero-metric-box">
                      <div className="hero-metric-label">Departments</div>
                      <div className="hero-metric-val">CSE · ECE · ME</div>
                    </div>
                    <div className="hero-metric-box">
                      <div className="hero-metric-label">Timetable</div>
                      <div className="hero-metric-val">Published v3</div>
                    </div>
                    <div className="hero-metric-box">
                      <div className="hero-metric-label">Threshold</div>
                      <div className="hero-metric-val">75% + DL/ML</div>
                    </div>
                  </div>
                  <div className="hero-panel-rows">
                    <div className="hero-panel-row">
                      <strong>Attendance Cushion Engine</strong>
                      <span>Calculates reserve classes and approved DL/ML adjustments</span>
                    </div>
                    <div className="hero-panel-row">
                      <strong>Department Circular Register</strong>
                      <span>Sequential CSE/2026/NNN numbering with read counts</span>
                    </div>
                    <div className="hero-panel-row">
                      <strong>Role-Scoped Workspaces</strong>
                      <span>Dedicated views for Students, Faculty, Deans, and Admins</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* All 6 Feature Texts in DOM in Reading Order */}
              <div className="landing-feat-texts">
                {FEATURES.map((feat, idx) => {
                  const isActive = activeIndex === idx;
                  return (
                    <section
                      key={feat.num}
                      aria-label={feat.title}
                      className={`landing-feat-pair ${isActive ? 'is-active' : ''}`}
                    >
                      <div className="landing-feat-left">
                        <div className="landing-feat-num">{feat.num}</div>
                        <h2 className="landing-feat-title">{feat.title}</h2>
                        <p className="landing-feat-desc">{feat.desc}</p>
                      </div>
                      <div className="landing-feat-right">
                        <div className="landing-right-label">What it does</div>
                        <ul className="landing-cap-list">
                          {feat.does.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                        <div className="landing-used-by">Used by: {feat.usedBy}</div>
                      </div>
                    </section>
                  );
                })}
              </div>

              {/* 3D Coverflow Deck */}
              <div className="cf-stage" aria-hidden="true">
                {FEATURE_CARDS.map((CardComp, idx) => (
                  <div
                    key={idx}
                    className="cf-card"
                    data-card-index={idx}
                    data-pos={getCardPos(idx, activeIndex)}
                  >
                    <CardComp />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 100vh Scroll Triggers: Hero (-1) + Features (0..5) */}
          <div className="landing-triggers">
            <div
              ref={(el) => { triggerRefs.current[0] = el; }}
              data-trigger-idx="-1"
              className="landing-trigger"
            />
            {FEATURES.map((f, idx) => (
              <div
                key={f.num}
                id={`feature-0${idx + 1}`}
                ref={(el) => { triggerRefs.current[idx + 1] = el; }}
                data-trigger-idx={idx}
                className="landing-trigger"
              />
            ))}
          </div>
        </div>

        {/* Reduced-motion fallback: normal stacked sections with inline cards */}
        <div className="landing-reduced-stack">
          {FEATURES.map((feat, idx) => {
            const CardComp = FEATURE_CARDS[idx];
            return (
              <section key={feat.num} className="landing-reduced-row">
                <div>
                  <div className="landing-feat-num">{feat.num}</div>
                  <h2 className="landing-feat-title">{feat.title}</h2>
                  <p className="landing-feat-desc">{feat.desc}</p>
                  <div className="landing-used-by" style={{ marginTop: 12 }}>
                    Used by: {feat.usedBy}
                  </div>
                </div>
                <div className="cf-card landing-reduced-card" aria-hidden="true">
                  <CardComp />
                </div>
              </section>
            );
          })}
        </div>

        {/* Final Screen: Roles Table */}
        <section
          id="roles"
          ref={(el) => { triggerRefs.current[FEATURES.length + 1] = el; }}
          data-trigger-idx={FEATURES.length}
          className="landing-roles-screen"
        >
          <h2 className="landing-roles-title">Roles</h2>
          <table className="landing-roles-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>What they do</th>
                <th>Where they start</th>
              </tr>
            </thead>
            <tbody>
              {ROLES_TABLE.map((r) => (
                <tr key={r.role}>
                  <td><strong>{r.role}</strong></td>
                  <td>{r.does}</td>
                  <td><code>{r.starts}</code></td>
                </tr>
              ))}
            </tbody>
          </table>

          <footer className="amazon-footer">
            <button
              type="button"
              className="amazon-back-top"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            >
              Back to top
            </button>
            <div className="amazon-footer-main">
              <div className="amazon-footer-cols">
                <div>
                  <div className="amazon-footer-heading">Get to Know AcadFlow</div>
                  <ul className="amazon-footer-links">
                    <li><a href="#features">Platform Overview</a></li>
                    <li><a href="#roles">Role Matrix</a></li>
                    <li><Link to="/login">Sign in to Workspace</Link></li>
                  </ul>
                </div>
                <div>
                  <div className="amazon-footer-heading">Academic Modules</div>
                  <ul className="amazon-footer-links">
                    <li><a href="#feature-01">Targeted Notices</a></li>
                    <li><a href="#feature-02">Timetable &amp; Clashes</a></li>
                    <li><a href="#feature-03">Attendance Cushion</a></li>
                    <li><a href="#feature-04">Leave &amp; Duty Leave</a></li>
                  </ul>
                </div>
                <div>
                  <div className="amazon-footer-heading">Governance &amp; Admin</div>
                  <ul className="amazon-footer-links">
                    <li><a href="#feature-05">Department Circulars</a></li>
                    <li><a href="#feature-06">Admin Console</a></li>
                    <li><span>Role-Scoped RBAC</span></li>
                    <li><span>Immutable Audit Log</span></li>
                  </ul>
                </div>
                <div>
                  <div className="amazon-footer-heading">Environment</div>
                  <ul className="amazon-footer-links">
                    <li><span>Local Synthetic Demo</span></li>
                    <li><span>Departments: CSE, ECE, ME</span></li>
                    <li><span>Versioned Timetables</span></li>
                  </ul>
                </div>
              </div>
            </div>
            <div className="amazon-footer-bottom">
              <div className="amazon-footer-bottom-inner">
                <div className="amazon-footer-brand">AcadFlow</div>
                <p className="landing-disclaimer">
                  Course project, Full Stack AI Engineering. Demo data only. No real student records.
                </p>
                <Link to="/login" className="landing-signin-btn">
                  Sign in
                </Link>
              </div>
            </div>
          </footer>
        </section>
      </main>
    </div>
  );
}
