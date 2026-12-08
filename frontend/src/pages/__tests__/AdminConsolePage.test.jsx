import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AdminConsolePage from '../admin/AdminConsolePage.jsx';
import { adminConsoleApi } from '../../api/endpoints.js';

vi.mock('../../api/endpoints.js', () => ({
  adminApi: {
    getMeta: vi.fn().mockResolvedValue({ data: { departments: [], semesters: [], courses: [], faculty: [] } }),
    createCourse: vi.fn(),
  },
  circularsApi: {
    withdraw: vi.fn(),
  },
  adminConsoleApi: {
    getDepartments: vi.fn(),
    getOverview: vi.fn(),
    getSystemHealth: vi.fn(),
    getUsersPaged: vi.fn(),
    getUserDetail: vi.fn(),
    createUser: vi.fn(),
    updateUser: vi.fn(),
    bulkUsers: vi.fn(),
    downloadUsersTemplate: vi.fn(),
    previewUsersCsv: vi.fn(),
    commitUsersCsv: vi.fn(),
    exportUsersCsv: vi.fn(),
    getPolicies: vi.fn(),
    previewPolicyImpact: vi.fn(),
    updatePolicies: vi.fn(),
    restorePolicy: vi.fn(),
    getAuditLogsPaged: vi.fn(),
  },
}));

function renderAdmin(ui) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('AdminConsolePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminConsoleApi.getDepartments.mockResolvedValue({
      data: [{ id: 1, code: 'CSE', name: 'Computer Science & Engineering', student_count: 40, faculty_count: 3, course_count: 5, dean: { id: 2, name: 'Coord Vijay' } }],
    });
    adminConsoleApi.getOverview.mockResolvedValue({
      data: {
        needs_attention: {
          users_without_department: [],
          mentees_without_mentor: [{ id: 9, name: 'Karan', email: 'karan@acadflow.edu', roll_no: '26CSE004' }],
          courses_without_instructor: [],
          failed_health_checks: [],
        },
        system_status: { ok: true, database_backend: 'sqlite', app_version: '1.0.0' },
        recent_actions: [{ id: 1, entity: 'user', entity_id: '9', action: 'user_created', actor_name: 'Admin Sunita', reason: 'Admin created user', created_at: '2026-12-08T10:00:00Z' }],
      },
    });
    adminConsoleApi.getUsersPaged.mockResolvedValue({
      data: {
        items: [{ id: 1, name: 'Amara Osei', email: 'student@acadflow.edu', role: 'student', department_id: 1, department_code: 'CSE', roll_no: '24CSE000', is_active: true }],
        total: 1,
        page: 1,
        page_size: 15,
      },
    });
    adminConsoleApi.createUser.mockResolvedValue({
      data: { id: 99, email: 'newu@acadflow.edu', temp_password: 'Af@12349', must_change_password: true },
    });
    adminConsoleApi.getPolicies.mockResolvedValue({
      data: {
        current: {
          id: 1, version: 'v1', w_margin: 50, w_trend: 20, w_deadline: 20, w_missed: 10,
          t_watch: 30, t_risk: 55, t_critical: 80, min_classes: 8, condonation_floor_pct: 65,
          notice_reach_threshold: 100, notice_daily_rate_limit: 20,
          leave_dl_counts_as_present: true, leave_ml_counts_as_present: true,
          timetable_default_periods: 8, timetable_default_duration_min: 60,
        },
        history: [],
      },
    });
    adminConsoleApi.previewPolicyImpact.mockResolvedValue({ data: { students_evaluated: 40, students_changing_band: 3 } });
  });

  it('renders secondary nav and Overview compact lists', async () => {
    renderAdmin(<AdminConsolePage />);
    expect(screen.getByText('Admin Console')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'System health' })).toBeInTheDocument();

    expect(await screen.findByText('Mentees without a mentor')).toBeInTheDocument();
    expect(screen.getByText(/System status:/)).toBeInTheDocument();
    expect(screen.getByText('user_created')).toBeInTheDocument();
  });

  it('creates a user in Users section and displays one-time temporary password', async () => {
    renderAdmin(<AdminConsolePage defaultSection="users" />);
    expect(await screen.findByText('Amara Osei')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /New User/i }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'New Student' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'newu@acadflow.edu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create User' }));

    await waitFor(() => expect(adminConsoleApi.createUser).toHaveBeenCalled());
    expect(await screen.findByText('Af@12349')).toBeInTheDocument();
  });

  it('runs dry-run policy impact preview in Risk & policies section', async () => {
    renderAdmin(<AdminConsolePage defaultSection="policies" />);
    expect(await screen.findByText('Risk Weights, Thresholds & Policies')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Impact Preview' }));
    expect(await screen.findByText(/of 40 students would change risk band/)).toBeInTheDocument();
  });
});
