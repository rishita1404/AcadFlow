import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import useIsMobile from '../hooks/useIsMobile.js';
import MobileStartScreen from '../features/landing/MobileStartScreen.jsx';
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
  const isMobile = useIsMobile();
  // -1 = hero, 0..5 = feature 01..06, 6 = final roles screen
  const [activeIndex, setActiveIndex] = useState(-1);
  const [heroTilt, setHeroTilt] = useState({ rx: 3, ry: -5 });
  const triggerRefs = useRef([]);

  const handleHeroMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setHeroTilt({ rx: Number((-ny * 8).toFixed(2)), ry: Number((nx * 10).toFixed(2)) });
  };

  const handleHeroLeave = () => setHeroTilt({ rx: 3, ry: -5 });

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
      { threshold: 0, rootMargin: '-25% 0px -25% 0px' }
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

  if (isMobile) {
    return <MobileStartScreen />;
  }

  return (
    <div className="landing-root">
      <a href="#main-content" className="landing-skip">
        Skip to main content
      </a>

      <header className="landing-header">
        <div className="landing-header-inner">
          <Link to="/" className="landing-logo" aria-label="AcadFlow Home">
            <span className="landing-logo-icon" aria-hidden="true">
              <BookOpen size={20} strokeWidth={2.2} />
            </span>
            <span>AcadFlow</span>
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
        {/* Left Vertical Progress Rail — visible only while browsing features 01..06 */}
        <nav
          className={`landing-rail ${activeIndex >= 0 && activeIndex < FEATURES.length ? '' : 'is-hidden'}`}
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

        {/* Screen 1: Standalone Light Hero Section (never overlaps features) */}
        <section
          ref={(el) => { triggerRefs.current[0] = el; }}
          data-trigger-idx="-1"
          className="landing-hero-section"
        >
          <div className="landing-hero-grid">
            <div className="landing-hero-copy">
              <div className="landing-eyebrow">Unified academic platform</div>
              <h1 className="landing-h1">
                Reach the right people.
                <br />
                Publish without clashes.
                <br />
                <em>Support students early.</em>
              </h1>
              <p className="landing-subline">
                One workspace for attendance cushions, versioned timetables, targeted notices, leave approvals, and department circulars.
              </p>
              <div className="landing-hero-actions">
                <Link to="/login" className="landing-signin-btn">
                  Sign in
                </Link>
                <a href="#features" className="landing-scroll-cue">
                  Scroll to explore
                </a>
              </div>
              <div className="landing-hero-meta">
                <span className="landing-meta-pill">Notices</span>
                <span className="landing-meta-pill">Timetable</span>
                <span className="landing-meta-pill">Attendance buffer</span>
                <span className="landing-meta-pill">Early warnings</span>
              </div>
            </div>

            <div
              className="landing-hero-scene-wrap"
              aria-hidden="true"
              onMouseMove={handleHeroMove}
              onMouseLeave={handleHeroLeave}
            >
              <div
                className="hero-3d-stage"
                style={{
                  transform: `perspective(1200px) rotateX(${heroTilt.rx}deg) rotateY(${heroTilt.ry}deg)`,
                }}
              >
                {/* Back layered card: Timetable strip */}
                <div className="hero-3d-back">
                  <div className="hero-3d-kicker">TIMETABLE · PUBLISHED V3</div>
                  <div className="hero-3d-slots">
                    <span>Mon · CS501</span>
                    <span>Tue · CS502</span>
                    <span>Wed · Lab 201</span>
                    <span className="is-warn">Thu · 1 advisory</span>
                  </div>
                </div>

                {/* Main front 3D card: Live Academic Pulse */}
                <div className="hero-3d-front">
                  <div className="hero-3d-front-head">
                    <div>
                      <div className="hero-3d-kicker">AUTUMN 2026 · WORKSPACE</div>
                      <div className="hero-3d-title">Department Operations</div>
                    </div>
                    <span className="hero-3d-pill">CSE · ECE · ME</span>
                  </div>

                  <div className="hero-3d-meter">
                    <div className="hero-3d-meter-top">
                      <span>Effective Attendance Cushion</span>
                      <strong>78.0% · 2 reserve</strong>
                    </div>
                    <div className="hero-3d-bar">
                      <div className="hero-3d-bar-fill" style={{ width: '78%' }} />
                    </div>
                  </div>

                  <div className="hero-3d-feed">
                    <div className="hero-3d-feed-item">
                      <span className="hero-3d-tag is-ok">Notice</span>
                      <div>
                        <strong>OS Lab Record Submission</strong>
                        <p>24 recipients · 18 read · 12 marked done</p>
                      </div>
                    </div>
                    <div className="hero-3d-feed-item">
                      <span className="hero-3d-tag is-watch">Circular</span>
                      <div>
                        <strong>CSE/2026/014 · Mid-Term Schedule</strong>
                        <p>Issued by Dean · Verified across 3 sections</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Floating front-bottom badge card */}
                <div className="hero-3d-badge">
                  <div className="hero-3d-kicker">LEAVE &amp; DL/ML</div>
                  <div className="hero-3d-badge-val">Approved DL applies only on absent slots</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div id="features" className="landing-scroll-wrap">
          {/* Sticky Dark-Navy Stage for Features 01..06 */}
          <div className="landing-sticky-stage">
            <div className="landing-stage-inner">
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

          {/* Scroll Triggers: Features (0..5) */}
          <div className="landing-triggers">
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
