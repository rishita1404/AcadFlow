import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  User,
  Shield,
  GraduationCap,
  BookOpen,
  Users,
  Building2,
  KeyRound,
  LogOut,
  Phone,
  Bell,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { profileApi } from '../api/endpoints.js';
import { useAuth } from '../app/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import SummaryStrip from '../components/ui/SummaryStrip.jsx';
import Tabs from '../components/ui/Tabs.jsx';
import { Section } from '../components/ui/Section.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import { FormSection } from '../components/ui/FormSection.jsx';
import Input from '../components/ui/Input.jsx';
import Button from '../components/ui/Button.jsx';
import PreferencesPanel from '../components/PreferencesPanel.jsx';
import { toast } from '../components/ui/Toast.jsx';

const DUTY_META = {
  student: { label: 'Student', Icon: GraduationCap },
  instructor: { label: 'Instructor', Icon: BookOpen },
  trainer: { label: 'Trainer', Icon: Building2 },
  mentor: { label: 'Mentor', Icon: Users },
  course_coordinator: { label: 'Course Coordinator', Icon: Shield },
  coordinator: { label: 'Coordinator / Dean', Icon: Shield },
  dean: { label: 'Dean', Icon: Shield },
  admin: { label: 'Administrator', Icon: Shield },
};

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function DetailRow({ label, value }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '180px 1fr',
        gap: 'var(--space-4)',
        padding: '10px 0',
        borderBottom: '1px solid var(--border)',
        fontSize: 13,
      }}
    >
      <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{label}</span>
      <span style={{ color: 'var(--ink-900)', fontWeight: 500 }}>{value ?? '—'}</span>
    </div>
  );
}

export default function ProfilePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'account' ? 'account' : 'overview';
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    const t = searchParams.get('tab') === 'account' ? 'account' : 'overview';
    setActiveTab(t);
  }, [searchParams]);

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    if (nextTab === 'account') {
      setSearchParams({ tab: 'account' }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const { logout } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: profile, isLoading, isError, refetch } = useQuery({
    queryKey: ['my-profile'],
    queryFn: () => profileApi.getProfile().then((r) => r.data),
  });

  // Account form state
  const [phone, setPhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [confirmSignOutAll, setConfirmSignOutAll] = useState(false);

  useEffect(() => {
    if (profile) {
      setPhone(profile.phone || '');
    }
  }, [profile]);

  const phoneMutation = useMutation({
    mutationFn: (nextPhone) => profileApi.updatePhone(nextPhone).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-profile'] });
      toast.success('Phone number updated.');
    },
    onError: (err) => {
      const msg = err?.response?.data?.detail || 'Could not update phone number.';
      toast.error(typeof msg === 'string' ? msg : 'Invalid phone number.');
    },
  });

  const passwordMutation = useMutation({
    mutationFn: (payload) => profileApi.changePassword(payload).then((r) => r.data),
    onSuccess: (res) => {
      if (res?.access_token) {
        localStorage.setItem('acadflow_token', res.access_token);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwError('');
      qc.invalidateQueries({ queryKey: ['my-profile'] });
      toast.success('Password updated. Other sessions signed out.');
    },
    onError: (err) => {
      const msg = err?.response?.data?.detail || 'Could not change password.';
      setPwError(typeof msg === 'string' ? msg : 'Could not change password.');
    },
  });

  const signOutAllMutation = useMutation({
    mutationFn: () => profileApi.signOutAll().then((r) => r.data),
    onSuccess: async () => {
      setConfirmSignOutAll(false);
      toast.success('Signed out of all devices.');
      await logout();
      navigate('/login');
    },
    onError: () => {
      setConfirmSignOutAll(false);
      toast.error('Could not sign out of all devices.');
    },
  });

  const handlePhoneSubmit = (e) => {
    e.preventDefault();
    phoneMutation.mutate(phone.trim() || null);
  };

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    setPwError('');
    if (!currentPassword) {
      setPwError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPwError('New password must be at least 8 characters and include uppercase, lowercase, and a digit.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    passwordMutation.mutate({
      current_password: currentPassword,
      new_password: newPassword,
      confirm_password: confirmPassword,
    });
  };

  if (isLoading) {
    return (
      <div style={{ maxWidth: 960, margin: '0 auto', padding: 'var(--space-6) 0', color: 'var(--text-muted)' }}>
        Loading profile…
      </div>
    );
  }

  if (isError || !profile) {
    return (
      <div style={{ maxWidth: 960, margin: '0 auto', padding: 'var(--space-6) 0', color: 'var(--crit-fg)' }}>
        <p style={{ margin: '0 0 12px' }}>Could not load your profile.</p>
        <Button variant="secondary" size="sm" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const duties = profile.duties && profile.duties.length > 0 ? profile.duties : [profile.role];
  const sp = profile.student_profile;
  const fp = profile.faculty_profile;
  const dp = profile.dean_profile;
  const ap = profile.admin_profile;

  const studentCourseCols = [
    { key: 'code', label: 'Code', sortable: true },
    { key: 'name', label: 'Course', sortable: true },
    { key: 'present', label: 'Present', align: 'right' },
    { key: 'dl', label: 'DL', align: 'right' },
    { key: 'ml', label: 'ML', align: 'right' },
    {
      key: 'status',
      label: 'Attendance status',
      render: (val, row) => (
        <Link
          to="/student/attendance"
          style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}
        >
          {row.attendance_pct != null ? `${row.attendance_pct}% · ${val}` : val}
        </Link>
      ),
    },
  ];

  const facultyDutyCols = [
    { key: 'duty', label: 'Duty' },
    { key: 'scope', label: 'Scope' },
  ];

  const facultyCourseCols = [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Course' },
    { key: 'role', label: 'Assignment' },
  ];

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', color: 'var(--text)' }}>
      {/* Header with initials avatar, name, email, role & duty badges */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-5)',
          paddingBottom: 'var(--space-6)',
          marginBottom: 'var(--space-6)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            background: 'var(--accent)',
            color: 'var(--on-dark)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--font-serif)',
            fontSize: 20,
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {getInitials(profile.name)}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <PageHeader
            title={profile.name}
            subtitle={`${profile.email}${profile.department_name ? ` · ${profile.department_name}` : ''}`}
            style={{ marginBottom: 8 }}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {duties.map((d) => {
              const meta = DUTY_META[d] || { label: d, Icon: User };
              const IconComp = meta.Icon;
              return (
                <span
                  key={d}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 'var(--radius-pill)',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--ink-900)',
                  }}
                >
                  <IconComp size={13} strokeWidth={1.8} />
                  <span>{meta.label}</span>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <SummaryStrip items={profile.summary || []} />

      <Tabs
        value={activeTab}
        onChange={handleTabChange}
        tabs={[
          { key: 'overview', label: 'Overview' },
          { key: 'account', label: 'Account' },
        ]}
      />

      {activeTab === 'overview' && (
        <div style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-card)',
          padding: 'var(--space-6)',
          boxShadow: 'var(--shadow-card)',
        }}>
          {/* Student Overview */}
          {sp && (
            <>
              <Section title="Academic Details" description="Read-only institutional record">
                <div style={{ borderTop: '1px solid var(--border)' }}>
                  <DetailRow label="Roll number" value={sp.roll_no} />
                  <DetailRow label="Batch" value={sp.batch} />
                  <DetailRow label="Programme" value={sp.programme} />
                  <DetailRow label="Semester" value={sp.semester} />
                  <DetailRow label="Section" value={sp.section || '—'} />
                  <DetailRow label="Department" value={sp.department_name} />
                  <DetailRow
                    label="Faculty mentor"
                    value={sp.mentor ? `${sp.mentor.name} (${sp.mentor.email})` : 'Not assigned'}
                  />
                </div>
              </Section>

              <Section
                title="Enrolled Courses & Attendance"
                actions={
                  <Link
                    to="/student/attendance"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 13,
                      fontWeight: 600,
                      color: 'var(--accent)',
                      textDecoration: 'none',
                    }}
                  >
                    <span>Open attendance</span>
                    <ArrowRight size={14} />
                  </Link>
                }
              >
                <DataTable
                  columns={studentCourseCols}
                  rows={sp.courses || []}
                  emptyText="No enrolled courses found."
                />
              </Section>

              <Section title="Leave Summary">
                <div style={{ borderTop: '1px solid var(--border)' }}>
                  <DetailRow label="Total requests" value={sp.leave_summary?.total ?? 0} />
                  <DetailRow label="Approved" value={sp.leave_summary?.approved ?? 0} />
                  <DetailRow label="Pending" value={sp.leave_summary?.pending ?? 0} />
                  <DetailRow label="Rejected" value={sp.leave_summary?.rejected ?? 0} />
                </div>
              </Section>
            </>
          )}

          {/* Faculty / Trainer Overview */}
          {fp && (
            <>
              <Section title="Faculty & Duty Scope" description="Read-only teaching and mentoring assignments">
                <div style={{ borderTop: '1px solid var(--border)', marginBottom: 'var(--space-5)' }}>
                  <DetailRow label="Department" value={fp.department_name} />
                  <DetailRow label="Assigned mentees" value={fp.mentee_count} />
                  {fp.organization_name && (
                    <DetailRow label="Organisation" value={fp.organization_name} />
                  )}
                </div>
                <DataTable
                  columns={facultyDutyCols}
                  rows={fp.duties_detail || []}
                  emptyText="No duties assigned."
                />
              </Section>

              <Section title="Courses Taught">
                <DataTable
                  columns={facultyCourseCols}
                  rows={fp.courses || []}
                  emptyText="No courses assigned."
                />
              </Section>
            </>
          )}

          {/* Dean / Coordinator Overview */}
          {dp && (
            <Section title="Department Oversight" description="Read-only department summary">
              <div style={{ borderTop: '1px solid var(--border)' }}>
                <DetailRow label="Department" value={dp.department_name} />
                <DetailRow label="Students" value={dp.student_count} />
                <DetailRow label="Teachers" value={dp.teacher_count} />
                <DetailRow label="Pending approvals" value={dp.pending_approvals} />
              </div>
            </Section>
          )}

          {/* Admin Overview */}
          {ap && (
            <Section
              title="Administration"
              actions={
                <Link
                  to={ap.admin_console_path || '/admin'}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--accent)',
                    textDecoration: 'none',
                  }}
                >
                  <span>Open Admin Console</span>
                  <ArrowRight size={14} />
                </Link>
              }
            >
              <div style={{ borderTop: '1px solid var(--border)' }}>
                <DetailRow label="Role" value={ap.role_label} />
                <DetailRow label="Total users" value={ap.total_users} />
              </div>
            </Section>
          )}

          {/* Recent Activity (all roles) */}
          <Section
            title="Recent activity"
            description="Your last 10 recorded account and workflow actions"
            divider={false}
          >
            {(!profile.recent_activity || profile.recent_activity.length === 0) ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '8px 0' }}>
                No recent activity recorded yet.
              </div>
            ) : (
              <div style={{ borderTop: '1px solid var(--border)' }}>
                {profile.recent_activity.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 'var(--space-4)',
                      padding: '10px 0',
                      borderBottom: '1px solid var(--border)',
                      fontSize: 13,
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 600, color: 'var(--ink-900)' }}>
                        {item.action.replaceAll('_', ' ')}
                      </span>
                      {item.reason && (
                        <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>
                          — {item.reason}
                        </span>
                      )}
                    </div>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 12,
                        color: 'var(--text-muted)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Clock size={12} />
                      {formatDateTime(item.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      )}

      {activeTab === 'account' && (
        <div>
          <Section title="Contact Details" description="Update your phone number for academic alerts.">
            <form onSubmit={handlePhoneSubmit} style={{ maxWidth: 420 }}>
              <FormSection>
                <Input
                  id="profile-phone"
                  label="Phone number"
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  hint="Digits, spaces, +, -, or parentheses (7–20 characters)."
                />
                <div>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={phoneMutation.isPending}
                    icon={<Phone size={14} />}
                  >
                    Save phone number
                  </Button>
                </div>
              </FormSection>
            </form>
          </Section>

          <Section
            title="Notification Preferences"
            description="Manage reminder offsets and delivery channels."
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, color: 'var(--text-muted)', fontSize: 12 }}>
              <Bell size={14} />
              <span>Changes apply across your account immediately.</span>
            </div>
            <PreferencesPanel />
          </Section>

          <Section
            title="Change Password"
            description="Changing your password signs out all other active sessions."
          >
            <form onSubmit={handlePasswordSubmit} style={{ maxWidth: 420 }}>
              <FormSection>
                <Input
                  id="current-password"
                  label="Current password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                />
                <Input
                  id="new-password"
                  label="New password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  hint="At least 8 characters with uppercase, lowercase, and a digit."
                  autoComplete="new-password"
                />
                <Input
                  id="confirm-password"
                  label="Confirm new password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                />
                {pwError && (
                  <div role="alert" style={{ fontSize: 12, color: 'var(--crit-fg)', fontWeight: 600 }}>
                    {pwError}
                  </div>
                )}
                <div>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={passwordMutation.isPending}
                    icon={<KeyRound size={14} />}
                  >
                    Update password
                  </Button>
                </div>
              </FormSection>
            </form>
          </Section>

          <Section
            title="Sessions"
            description="Sign out of AcadFlow on all browsers and devices."
            divider={false}
          >
            {!confirmSignOutAll ? (
              <Button
                type="button"
                variant="danger"
                icon={<LogOut size={14} />}
                onClick={() => setConfirmSignOutAll(true)}
              >
                Sign out of all devices
              </Button>
            ) : (
              <div
                role="alertdialog"
                aria-label="Sign out of all devices?"
                style={{
                  maxWidth: 460,
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-input)',
                  border: '1px solid var(--crit-fg)',
                  background: 'var(--crit-bg)',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 4 }}>
                  Sign out of all devices?
                </div>
                <p style={{ fontSize: 12, color: 'var(--text)', margin: '0 0 12px' }}>
                  This revokes all active sessions, including this one, and returns you to the sign-in page.
                </p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmSignOutAll(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    loading={signOutAllMutation.isPending}
                    onClick={() => signOutAllMutation.mutate()}
                  >
                    Sign out everywhere
                  </Button>
                </div>
              </div>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}
