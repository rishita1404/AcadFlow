import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { adminConsoleApi } from '../../api/endpoints.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import { AdminOverviewSection, AdminSystemHealthSection } from './sections/AdminOverviewSection.jsx';
import AdminUsersSection from './sections/AdminUsersSection.jsx';
import {
  AdminDepartmentsSection,
  AdminCoursesSection,
  AdminAssignmentsSection,
  AdminRoomsSection,
} from './sections/AdminAcademicsSection.jsx';
import {
  AdminRiskPoliciesSection,
  AdminCircularsSection,
  AdminAuditSection,
} from './sections/AdminGovernanceSection.jsx';

const SECTIONS = [
  { key: 'overview', label: 'Overview' },
  { key: 'users', label: 'Users' },
  { key: 'departments', label: 'Departments' },
  { key: 'courses', label: 'Courses & sections' },
  { key: 'assignments', label: 'Assignments' },
  { key: 'rooms', label: 'Rooms' },
  { key: 'policies', label: 'Risk & policies' },
  { key: 'circulars', label: 'Circulars' },
  { key: 'audit', label: 'Audit log' },
  { key: 'health', label: 'System health' },
];

export default function AdminConsolePage({ defaultSection = 'overview' }) {
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = searchParams.get('section') || defaultSection;

  const setSection = (key) => {
    setSearchParams({ section: key }, { replace: true });
  };

  const { data: departments = [] } = useQuery({
    queryKey: ['admin-departments'],
    queryFn: () => adminConsoleApi.getDepartments().then((r) => r.data),
  });

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">Admin Console</h1>
          <div className="mob-reg-sub">System administration &amp; governance</div>
        </div>

        <div className="mob-action-card" style={{ fontSize: 14, color: 'var(--ink-900)' }}>
          <strong>Note:</strong> Full editing and CSV import are easier on a laptop.
        </div>

        <div className="mob-segmented" role="tablist" aria-label="Admin sections">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={activeSection === s.key}
              className={`mob-seg-btn ${activeSection === s.key ? 'is-active' : ''}`}
              onClick={() => setSection(s.key)}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 12, overflowX: 'auto' }}>
          {activeSection === 'overview' && <AdminOverviewSection onNavigateSection={setSection} />}
          {activeSection === 'users' && <AdminUsersSection departments={departments} />}
          {activeSection === 'departments' && <AdminDepartmentsSection />}
          {activeSection === 'courses' && <AdminCoursesSection departments={departments} />}
          {activeSection === 'assignments' && <AdminAssignmentsSection />}
          {activeSection === 'rooms' && <AdminRoomsSection />}
          {activeSection === 'policies' && <AdminRiskPoliciesSection />}
          {activeSection === 'circulars' && <AdminCircularsSection />}
          {activeSection === 'audit' && <AdminAuditSection />}
          {activeSection === 'health' && <AdminSystemHealthSection />}
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', color: 'var(--text)' }}>
      <PageHeader
        title="Admin Console"
        subtitle="System administration, access control, academic structure, and policy governance."
      />

      {/* Secondary Navigation */}
      <nav
        aria-label="Admin sections"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
          paddingBottom: 'var(--space-4)',
          marginBottom: 'var(--space-6)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        {SECTIONS.map((s) => {
          const isActive = activeSection === s.key;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setSection(s.key)}
              aria-current={isActive ? 'page' : undefined}
              style={{
                padding: '6px 14px',
                borderRadius: 'var(--radius-pill)',
                border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                background: isActive ? 'var(--accent)' : 'var(--surface)',
                color: isActive ? 'var(--on-dark)' : 'var(--ink-900)',
                fontSize: 13,
                fontWeight: isActive ? 700 : 500,
                fontFamily: 'var(--font-sans)',
                cursor: 'pointer',
              }}
            >
              {s.label}
            </button>
          );
        })}
      </nav>

      <div style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-card)',
        padding: 'var(--space-6)',
        boxShadow: 'var(--shadow-card)',
      }}>
        {activeSection === 'overview' && <AdminOverviewSection onNavigateSection={setSection} />}
        {activeSection === 'users' && <AdminUsersSection departments={departments} />}
        {activeSection === 'departments' && <AdminDepartmentsSection />}
        {activeSection === 'courses' && <AdminCoursesSection departments={departments} />}
        {activeSection === 'assignments' && <AdminAssignmentsSection />}
        {activeSection === 'rooms' && <AdminRoomsSection departments={departments} />}
        {activeSection === 'policies' && <AdminRiskPoliciesSection />}
        {activeSection === 'circulars' && <AdminCircularsSection />}
        {activeSection === 'audit' && <AdminAuditSection />}
        {activeSection === 'health' && <AdminSystemHealthSection />}
      </div>
    </div>
  );
}
