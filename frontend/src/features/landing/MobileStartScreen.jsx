import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Calendar,
  Bell,
  FileText,
  Clock,
  ArrowRight,
  Users,
  X,
} from 'lucide-react';
import './MobileStartScreen.css';

const SEEN_START_KEY = 'acadflow_seen_start';
const SPLASH_MS = 850;

// Exact login roles defined in backend/app/core/permissions.py & router.jsx
const APP_ROLES = [
  {
    name: 'Student',
    desc: 'Attendance cushion, tasks, leave & timetable',
  },
  {
    name: 'Faculty',
    desc: 'Mark attendance, mentee leaves & courses',
  },
  {
    name: 'Coordinator',
    desc: 'Department summary, teachers & timetables',
  },
  {
    name: 'Admin',
    desc: 'Users, risk config & system console',
  },
];

function SlideIllustration({ slideKey }) {
  if (slideKey === 'attendance') {
    return (
      <div className="ms-stage" aria-hidden="true">
        <div className="ms-back-card">
          <span>CS502 · Database Systems</span>
          <strong style={{ color: 'var(--ink-900)' }}>80.0% · Safe</strong>
        </div>
        <div className="ms-illus-card">
          <div className="ms-illus-head">
            <span className="ms-illus-tag">
              <span className="ms-illus-icon-badge">
                <CheckCircle2 size={14} />
              </span>
              CS501 · Distributed Systems
            </span>
            <span className="ms-illus-pill">82.0%</span>
          </div>
          <div className="ms-bar-track">
            <div className="ms-bar-fill" />
            <div className="ms-bar-target" />
          </div>
          <div className="ms-illus-row">
            <span style={{ color: 'var(--text-muted)' }}>34 of 41 attended</span>
            <strong style={{ color: 'var(--ink-900)' }}>Can miss 3</strong>
          </div>
        </div>
      </div>
    );
  }

  if (slideKey === 'timetable') {
    return (
      <div className="ms-stage" aria-hidden="true">
        <div className="ms-back-card">
          <span>Lab File 2 · CS501</span>
          <strong style={{ color: 'var(--accent)' }}>Due tomorrow</strong>
        </div>
        <div className="ms-illus-card">
          <div className="ms-illus-head">
            <span className="ms-illus-tag">
              <span className="ms-illus-icon-badge">
                <Calendar size={14} />
              </span>
              Today’s Schedule
            </span>
            <span className="ms-illus-pill-accent">Next 09:00</span>
          </div>
          <div className="ms-illus-row">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Clock size={13} color="var(--accent)" />
              <strong style={{ color: 'var(--ink-900)' }}>09:00 · CS501</strong>
            </span>
            <span style={{ color: 'var(--text-muted)' }}>LH-204</span>
          </div>
          <div className="ms-illus-row">
            <span style={{ color: 'var(--text-muted)' }}>11:00 · CS502 Lab</span>
            <span style={{ color: 'var(--text-muted)' }}>Lab-2</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ms-stage" aria-hidden="true">
      <div className="ms-back-card">
        <span>Notice · Mid-sem timetable</span>
        <strong style={{ color: 'var(--accent)' }}>New</strong>
      </div>
      <div className="ms-illus-card">
        <div className="ms-illus-head">
          <span className="ms-illus-tag">
            <span className="ms-illus-icon-badge">
              <Bell size={14} />
            </span>
            Medical &amp; Duty Leave
          </span>
          <span className="ms-illus-pill">Approved</span>
        </div>
        <div className="ms-illus-row">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FileText size={13} color="var(--accent)" />
            <strong style={{ color: 'var(--ink-900)' }}>Medical Leave · 1 day</strong>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>Verified</span>
        </div>
        <div className="ms-illus-row">
          <span style={{ color: 'var(--text-muted)' }}>Counts as present</span>
          <strong style={{ color: 'var(--ink-900)' }}>Updated</strong>
        </div>
      </div>
    </div>
  );
}

const SLIDES = [
  {
    key: 'attendance',
    eyebrow: 'Attendance',
    title: 'Track your 75% cushion',
    body: 'See how many classes you can miss or need to attend next.',
  },
  {
    key: 'timetable',
    eyebrow: 'Timetable & Tasks',
    title: 'Classes and tasks synced',
    body: 'Check today’s periods and upcoming deadlines in one register.',
  },
  {
    key: 'leave',
    eyebrow: 'Leave & Alerts',
    title: 'Leaves and notices together',
    body: 'Submit medical or duty leave and get instant status updates.',
  },
];

export default function MobileStartScreen() {
  const navigate = useNavigate();
  const carouselRef = useRef(null);

  const [returningUser] = useState(() => {
    try {
      if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1') {
        return false;
      }
      return localStorage.getItem(SEEN_START_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [showSplash, setShowSplash] = useState(true);
  const [activeSlide, setActiveSlide] = useState(0);
  const [rolesOpen, setRolesOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (returningUser) {
        navigate('/login', { replace: true });
      } else {
        setShowSplash(false);
      }
    }, SPLASH_MS);

    return () => window.clearTimeout(timer);
  }, [returningUser, navigate]);

  const goToLogin = () => {
    try {
      localStorage.setItem(SEEN_START_KEY, '1');
    } catch {
      // ignore storage errors
    }
    navigate('/login');
  };

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeSlide && idx >= 0 && idx < SLIDES.length) {
      setActiveSlide(idx);
    }
  };

  const scrollToSlide = (idx) => {
    const el = carouselRef.current;
    if (!el) return;
    el.scrollTo({ left: idx * el.clientWidth, behavior: 'smooth' });
    setActiveSlide(idx);
  };

  if (showSplash) {
    return (
      <div className="ms-root" aria-label="AcadFlow loading">
        <div className="ms-splash">
          <div className="ms-splash-inner">
            <div className="ms-splash-logo-box" aria-hidden="true">
              <BookOpen size={30} strokeWidth={2.2} />
            </div>
            <div className="ms-splash-brand">AcadFlow</div>
            <div className="ms-splash-caption">Unified Academic Platform</div>
            <div className="ms-splash-bar" aria-hidden="true">
              <div className="ms-splash-bar-fill" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ms-root">
      {/* Top Bar */}
      <header className="ms-topbar">
        <div className="ms-brand-mini">
          <span className="ms-brand-mini-icon" aria-hidden="true">
            <BookOpen size={16} strokeWidth={2.2} />
          </span>
          <span>AcadFlow</span>
        </div>
        <button type="button" className="ms-skip-btn" onClick={goToLogin}>
          Skip
        </button>
      </header>

      {/* 3 Swipeable Onboarding Slides */}
      <div className="ms-carousel-wrap">
        <div
          ref={carouselRef}
          className="ms-carousel"
          onScroll={handleCarouselScroll}
          role="region"
          aria-roledescription="carousel"
          aria-label="Welcome highlights"
        >
          {SLIDES.map((s) => (
            <section key={s.key} className="ms-slide" aria-label={s.title}>
              <SlideIllustration slideKey={s.key} />
              <span className="ms-eyebrow">{s.eyebrow}</span>
              <h1 className="ms-slide-title">{s.title}</h1>
              <p className="ms-slide-body">{s.body}</p>
            </section>
          ))}
        </div>

        {/* Page Dots */}
        <div className="ms-dots" role="tablist" aria-label="Slide pagination">
          {SLIDES.map((s, idx) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={activeSlide === idx}
              aria-label={`Slide ${idx + 1} of ${SLIDES.length}: ${s.title}`}
              className={`ms-dot-btn ${activeSlide === idx ? 'is-active' : ''}`}
              onClick={() => scrollToSlide(idx)}
            >
              <span className="ms-dot" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>

      {/* Thumb-Zone Actions */}
      <div className="ms-bottom">
        <button type="button" className="ms-primary-btn" onClick={goToLogin}>
          Log in <ArrowRight size={18} />
        </button>
        <button type="button" className="ms-secondary-btn" onClick={() => setRolesOpen(true)}>
          <Users size={15} /> View supported roles
        </button>
      </div>

      {/* Roles Bottom Sheet */}
      {rolesOpen && (
        <div
          className="ms-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ms-roles-title"
          onClick={() => setRolesOpen(false)}
        >
          <div className="ms-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ms-sheet-handle" aria-hidden="true" />
            <div className="ms-sheet-head">
              <h2 id="ms-roles-title" className="ms-sheet-title">
                Supported Roles
              </h2>
              <button
                type="button"
                className="ms-sheet-close"
                aria-label="Close roles sheet"
                onClick={() => setRolesOpen(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="ms-role-list">
              {APP_ROLES.map((r) => (
                <div key={r.name} className="ms-role-row">
                  <div>
                    <div className="ms-role-name">{r.name}</div>
                    <div className="ms-role-desc">{r.desc}</div>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" className="ms-primary-btn" onClick={goToLogin}>
              Log in <ArrowRight size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
