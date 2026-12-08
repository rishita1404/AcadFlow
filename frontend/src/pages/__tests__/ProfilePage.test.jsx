import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProfilePage from '../ProfilePage.jsx';
import AppShell from '../../layouts/AppShell.jsx';
import { profileApi, preferencesApi, notificationApi } from '../../api/endpoints.js';

const mockLogout = vi.fn();
const mockSwitchRole = vi.fn();
let mockAuthState = {
  user: { id: 1, name: 'Aarav Sharma', email: 'aarav@acadflow.edu', role: 'student' },
  permissions: { primary_role: 'student', duties: ['student'], allowed_roles: ['student'] },
  activeRole: 'student',
  switchRole: mockSwitchRole,
  logout: mockLogout,
};

vi.mock('../../app/AuthContext.jsx', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('../../api/endpoints.js', () => ({
  profileApi: {
    getProfile: vi.fn(),
    updatePhone: vi.fn(),
    changePassword: vi.fn(),
    signOutAll: vi.fn(),
  },
  preferencesApi: {
    get: vi.fn(),
    update: vi.fn(),
  },
  notificationApi: {
    unreadCount: vi.fn(),
  },
}));

function renderWithProviders(ui, initialEntries = ['/profile']) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

const STUDENT_PROFILE = {
  id: 1,
  name: 'Aarav Sharma',
  email: 'aarav@acadflow.edu',
  phone: '+91 9876543210',
  role: 'student',
  department_name: 'Computer Science & Engineering',
  duties: ['student'],
  summary: [
    { label: 'Enrolled courses', value: 1 },
    { label: 'Average attendance', value: '86.0%' },
    { label: 'Approved leaves', value: 1 },
    { label: 'Pending leaves', value: 0 },
  ],
  student_profile: {
    roll_no: '24CAI001',
    batch: '2026',
    programme: 'B.Tech CSE',
    semester: 'Semester 5',
    section: 'A',
    department_name: 'Computer Science & Engineering',
    mentor: { id: 2, name: 'Dr. Priya Nair', email: 'priya@acadflow.edu' },
    courses: [
      {
        course_id: 10,
        code: 'CS301',
        name: 'Operating Systems',
        present: 18,
        dl: 1,
        ml: 0,
        held: 22,
        attendance_pct: 86.4,
        status: 'Safe',
      },
    ],
    leave_summary: { total: 1, approved: 1, pending: 0, rejected: 0 },
  },
  recent_activity: [
    { id: 1, entity: 'user', entity_id: 1, action: 'login_success', reason: 'Signed in', created_at: '2026-12-08T10:00:00Z' },
  ],
};

describe('ProfilePage & User Menu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState = {
      user: { id: 1, name: 'Aarav Sharma', email: 'aarav@acadflow.edu', role: 'student' },
      permissions: { primary_role: 'student', duties: ['student'], allowed_roles: ['student'] },
      activeRole: 'student',
      switchRole: mockSwitchRole,
      logout: mockLogout,
    };
    preferencesApi.get.mockResolvedValue({ data: { offsets: {}, channels: {} } });
    notificationApi.unreadCount.mockResolvedValue({ data: { unread_count: 0 } });
    profileApi.getProfile.mockResolvedValue({ data: STUDENT_PROFILE });
  });

  it('renders Student Overview with academic details, courses, and recent activity', async () => {
    renderWithProviders(<ProfilePage />);
    expect(await screen.findByText('Aarav Sharma')).toBeInTheDocument();
    expect(screen.getByText('24CAI001')).toBeInTheDocument();
    expect(screen.getByText('Operating Systems')).toBeInTheDocument();
    expect(screen.getByText(/Dr\. Priya Nair/)).toBeInTheDocument();
    expect(screen.getByText('login success')).toBeInTheDocument();
  });

  it('renders Faculty, Dean, and Admin role overviews', async () => {
    profileApi.getProfile.mockResolvedValueOnce({
      data: {
        id: 2,
        name: 'Dr. Priya Nair',
        email: 'priya@acadflow.edu',
        role: 'faculty',
        department_name: 'CSE',
        duties: ['instructor', 'mentor', 'trainer'],
        summary: [{ label: 'Courses', value: 2 }],
        faculty_profile: {
          department_name: 'CSE',
          organization_name: 'SkillForge Labs',
          mentee_count: 12,
          courses: [{ course_id: 1, code: 'CS301', name: 'OS', role: 'instructor' }],
          duties_detail: [{ duty: 'Academic Mentor', scope: '12 assigned mentee(s)' }],
        },
        recent_activity: [],
      },
    });
    const { unmount } = renderWithProviders(<ProfilePage />);
    expect(await screen.findByText('SkillForge Labs')).toBeInTheDocument();
    expect(screen.getByText('12 assigned mentee(s)')).toBeInTheDocument();
    unmount();

    profileApi.getProfile.mockResolvedValueOnce({
      data: {
        id: 3,
        name: 'Prof. Arvind Rao',
        email: 'dean@acadflow.edu',
        role: 'coordinator',
        duties: ['coordinator', 'dean'],
        summary: [{ label: 'Pending approvals', value: 4 }],
        dean_profile: {
          department_name: 'Computer Science & Engineering',
          student_count: 120,
          teacher_count: 14,
          pending_approvals: 4,
        },
        recent_activity: [],
      },
    });
    const { unmount: unmountDean } = renderWithProviders(<ProfilePage />);
    expect(await screen.findByText('Department Oversight')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    unmountDean();

    profileApi.getProfile.mockResolvedValueOnce({
      data: {
        id: 4,
        name: 'Admin User',
        email: 'admin@acadflow.edu',
        role: 'admin',
        duties: ['admin'],
        summary: [{ label: 'Role', value: 'Admin' }],
        admin_profile: {
          role_label: 'System Administrator',
          total_users: 200,
          admin_console_path: '/admin',
        },
        recent_activity: [],
      },
    });
    renderWithProviders(<ProfilePage />);
    expect(await screen.findByText('Open Admin Console')).toBeInTheDocument();
  });

  it('handles Account tab phone update, password validation, and sign out all', async () => {
    profileApi.updatePhone.mockResolvedValue({ data: { phone: '+91 99999 88888' } });
    profileApi.changePassword.mockResolvedValue({ data: { message: 'ok', access_token: 'tok2' } });
    profileApi.signOutAll.mockResolvedValue({ data: { message: 'ok' } });

    renderWithProviders(<ProfilePage />, ['/profile?tab=account']);
    expect(await screen.findByLabelText('Phone number')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '+91 99999 88888' } });
    fireEvent.click(screen.getByRole('button', { name: /Save phone number/i }));
    await waitFor(() => expect(profileApi.updatePhone).toHaveBeenCalledWith('+91 99999 88888'));

    // Weak password shows error without calling API
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'OldPass123' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'weak' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'weak' } });
    fireEvent.click(screen.getByRole('button', { name: /Update password/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(profileApi.changePassword).not.toHaveBeenCalled();

    // Valid password calls API
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'NewPass1234' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'NewPass1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Update password/i }));
    await waitFor(() => expect(profileApi.changePassword).toHaveBeenCalled());

    // Sign out of all devices dialog
    fireEvent.click(screen.getByRole('button', { name: /Sign out of all devices/i }));
    expect(await screen.findByText('Sign out of all devices?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sign out everywhere/i }));
    await waitFor(() => expect(profileApi.signOutAll).toHaveBeenCalled());
  });

  it('opens top-bar User Menu with Profile, Preferences, role switcher, and Sign out', async () => {
    mockAuthState = {
      user: { id: 2, name: 'Dr. Priya Nair', email: 'priya@acadflow.edu', role: 'faculty' },
      permissions: {
        primary_role: 'faculty',
        duties: ['instructor', 'mentor'],
        allowed_roles: ['faculty', 'mentor'],
      },
      activeRole: 'faculty',
      switchRole: mockSwitchRole,
      logout: mockLogout,
    };

    renderWithProviders(
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/profile" element={<div>Profile Outlet</div>} />
        </Route>
      </Routes>
    );

    const trigger = screen.getByRole('button', { name: 'User menu' });
    fireEvent.click(trigger);

    expect(screen.getByRole('menuitem', { name: 'Profile' })).toHaveAttribute('href', '/profile');
    expect(screen.getByRole('menuitem', { name: 'Preferences' })).toHaveAttribute('href', '/profile?tab=account');
    expect(screen.getByText('Switch role')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Faculty Mentor' }));
    expect(mockSwitchRole).toHaveBeenCalledWith('mentor');
  });
});
