import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ArrowRight } from 'lucide-react';
import {
  HeroIsometricScene,
  SceneTargetedNotices,
  SceneTimetableVersions,
  SceneAttendanceSupport,
  SceneLeaveCalendar,
  SceneDeanViews,
  SceneAdminConsole,
} from '../features/landing/LandingScenes.jsx';
import '../features/landing/landing.css';

const FEATURES = [
  {
    num: '01 / 06',
    title: 'Targeted notices with read receipts',
    what: 'Compose notices with audience filters by department, semester, course, or mentoring group, and track who has read or completed them.',
    who: 'Faculty, coordinators, and deans send scoped updates without broadcasting to unrelated cohorts.',
    Scene: SceneTargetedNotices,
    alt: false,
    compact: false,
  },
  {
    num: '02 / 06',
    title: 'Timetable that warns, never blocks',
    what: 'Maintain versioned schedules with room and instructor clash checks that surface advisory warnings while still letting coordinators publish.',
    who: 'Coordinators manage drafts and diffs, while students and faculty view their live weekly schedule.',
    Scene: SceneTimetableVersions,
    alt: true,
    compact: true,
  },
  {
    num: '03 / 06',
    title: 'Attendance support and cushion tracking',
    what: 'Compute how many classes remain in reserve before falling below 75%, where DL and ML count as present only when marked absent.',
    who: 'Students preview absence impact ahead of time and mentors spot early drops in one table.',
    Scene: SceneAttendanceSupport,
    alt: false,
    compact: false,
  },
  {
    num: '04 / 06',
    title: 'Leave requests with calendar marks',
    what: 'Submit full-day or lecture-specific duty and medical leaves that appear directly on the attendance calendar once decided.',
    who: 'Students attach supporting notes or event details, and assigned mentors approve or reject from their inbox.',
    Scene: SceneLeaveCalendar,
    alt: true,
    compact: true,
  },
  {
    num: '05 / 06',
    title: 'Department circulars and dean views',
    what: 'Review 8-week risk band trends, course hotspots, mentor workload, and exam condonation eligibility in one audited view.',
    who: 'Deans and department coordinators export term reports and record official condonation decisions.',
    Scene: SceneDeanViews,
    alt: false,
    compact: false,
  },
  {
    num: '06 / 06',
    title: 'Admin console and policy calibration',
    what: 'Manage users, course assignments, risk engine weights, and inspect the immutable audit trail of institutional actions.',
    who: 'System administrators configure thresholds and verify platform health.',
    Scene: SceneAdminConsole,
    alt: true,
    compact: true,
  },
];

const ROLES = [
  {
    key: 'student',
    label: 'Student',
    capabilities: [
      ['Subject Cushion', 'View attendance percentages, reserve cushion, and impact previews per course.'],
      ['Calendar & Leave', 'Inspect daily lecture status, DL/ML badges, and submit medical or duty leave requests.'],
      ['Tasks & Notices', 'Track assignment deadlines alongside targeted department notices and reminders.'],
    ],
  },
  {
    key: 'faculty',
    label: 'Faculty',
    capabilities: [
      ['Attendance Marking', 'Mark session checklists or upload spreadsheets with preview warnings and upload undo.'],
      ['Needs Attention', 'Identify students with consecutive absences or band drops and log follow-up actions.'],
      ['Mentee Leave Inbox', 'Review medical and duty leave submissions for assigned mentees and record decisions.'],
    ],
  },
  {
    key: 'dean',
    label: 'Dean',
    capabilities: [
      ['Trends & Hotspots', 'Monitor multi-week department risk distributions, mentor load, and export Excel reports.'],
      ['Condonation Queue', 'Review mentor-recommended condonation requests above the configured floor percentage.'],
      ['Timetable Manager', 'Edit weekly department grids, inspect clash advisories, and publish schedule versions.'],
    ],
  },
  {
    key: 'admin',
    label: 'Admin',
    capabilities: [
      ['Risk Configuration', 'Calibrate scoring weights, condonation floor, and leave-counting policy flags.'],
      ['Users & Enrolments', 'Manage student, faculty, mentor, and coordinator accounts across departments.'],
      ['Audit & Telemetry', 'Inspect audited institutional actions and monitor backend health and worker status.'],
    ],
  },
];

export default function LandingPage() {
  const [activeRole, setActiveRole] = useState('student');
  const [heroFocus, setHeroFocus] = useState('timetable');
  const currentRole = ROLES.find((r) => r.key === activeRole) || ROLES[0];

  const handleHeroMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 14;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * -12;
    e.currentTarget.style.setProperty('--mx', `${nx.toFixed(2)}deg`);
    e.currentTarget.style.setProperty('--my', `${ny.toFixed(2)}deg`);
  };

  const handleHeroMouseLeave = (e) => {
    e.currentTarget.style.setProperty('--mx', '0deg');
    e.currentTarget.style.setProperty('--my', '0deg');
  };

  useEffect(() => {
    document.title = 'AcadFlow: Unified Academic Platform';
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) {
      document.querySelectorAll('.reveal-section').forEach((el) => el.classList.add('is-visible'));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    document.querySelectorAll('.reveal-section').forEach((el) => observer.observe(el));

    const onScroll = () => {
      const ratio = Math.min(1, window.scrollY / 600);
      document.documentElement.style.setProperty('--parallax', ratio.toFixed(3));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div className="landing-page">
      <a href="#main-content" className="landing-skip">
        Skip to main content
      </a>

      <header className="landing-header">
        <div className="landing-header-inner">
          <Link to="/" className="landing-logo">
            <BookOpen size={20} strokeWidth={2.1} aria-hidden="true" style={{ color: 'var(--accent)' }} />
            <span>AcadFlow</span>
          </Link>

          <nav className="landing-nav" aria-label="Landing navigation">
            <a href="#features" className="landing-nav-link">Features</a>
            <a href="#roles" className="landing-nav-link">Roles</a>
            <Link to="/login" className="landing-signin-btn">
              Sign in <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        {/* Hero */}
        <section
          className="landing-hero"
          onMouseMove={handleHeroMouseMove}
          onMouseLeave={handleHeroMouseLeave}
        >
          <div className="landing-container landing-hero-grid">
            <div>
              <div className="landing-eyebrow">Unified Academic Platform</div>
              <h1 className="landing-h1">
                Catch attendance shortfalls and schedule clashes before the term closes.
              </h1>
              <p className="landing-subline">
                One clear workspace for attendance cushions, department circulars, leave approvals, and versioned timetables.
              </p>
              <div className="landing-hero-pills" role="group" aria-label="Interactive workspace preview">
                {[
                  { key: 'timetable', label: '3D Timetable & Clashes' },
                  { key: 'cushion', label: 'Attendance Cushion' },
                  { key: 'circulars', label: 'Department Circulars' },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`landing-hero-pill ${heroFocus === item.key ? 'is-active' : ''}`}
                    onClick={() => setHeroFocus(item.key)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <Link to="/login" className="landing-signin-btn">
                Sign in <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            {heroFocus === 'timetable' && <HeroIsometricScene />}
            {heroFocus === 'cushion' && <SceneAttendanceSupport />}
            {heroFocus === 'circulars' && <SceneTargetedNotices />}
          </div>
        </section>

        {/* Six numbered feature sections */}
        <section id="features" className="landing-features" aria-label="Platform features">
          <div className="landing-container">
            {FEATURES.map(({ num, title, what, who, Scene, alt, compact }) => (
              <article
                key={num}
                className={`feature-row reveal-section${alt ? ' feature-row--alt' : ''}${compact ? ' feature-row--compact' : ''}`}
              >
                <div className="feature-copy">
                  <div className="feature-num">{num}</div>
                  <h2 className="feature-title">{title}</h2>
                  <p className="feature-desc">{what}</p>
                  <p className="feature-who">{who}</p>
                </div>
                <div className="feature-visual">
                  <Scene />
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* By role */}
        <section id="roles" className="landing-roles reveal-section" aria-label="Capabilities by role">
          <div className="landing-container">
            <div className="landing-eyebrow">By Role</div>
            <h2 className="feature-title" style={{ marginBottom: 'var(--space-4)' }}>
              Focused workspaces for each institutional duty
            </h2>

            <div className="role-tabs" role="tablist" aria-label="User roles">
              {ROLES.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  role="tab"
                  aria-selected={activeRole === r.key}
                  className="role-tab"
                  onClick={() => setActiveRole(r.key)}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div role="tabpanel" aria-label={`${currentRole.label} capabilities`}>
              <ul className="role-list">
                {currentRole.capabilities.map(([name, detail]) => (
                  <li key={name}>
                    <strong style={{ color: 'var(--ink-900)' }}>{name}</strong>
                    <span style={{ color: 'var(--text-muted)' }}>{detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Closing */}
        <section className="landing-closing reveal-section">
          <div className="landing-container">
            <h2 className="feature-title" style={{ marginBottom: 'var(--space-3)' }}>
              Explore the department workspace
            </h2>
            <p style={{ fontSize: 14, color: 'var(--text-muted)', margin: '0 0 var(--space-6)' }}>
              Course project, Full Stack AI Engineering. Demo data only. No real student records.
            </p>
            <Link to="/login" className="landing-signin-btn">
              Sign in <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>AcadFlow · Unified Academic Platform</span>
          <span>Course project, Full Stack AI Engineering</span>
        </div>
      </footer>
    </div>
  );
}
