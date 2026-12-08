import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CircularsFeedPage from '../CircularsFeedPage.jsx';
import CircularRegisterPage from '../CircularRegisterPage.jsx';
import { circularsApi } from '../../api/endpoints.js';

let mockAuthState = {
  user: { id: 1, name: 'Amara Osei', role: 'student', department_id: 1 },
  activeRole: 'student',
};

vi.mock('../../app/AuthContext.jsx', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('../../api/endpoints.js', () => ({
  circularsApi: {
    getMeta: vi.fn(),
    preview: vi.fn(),
    create: vi.fn(),
    getFeed: vi.fn(),
    getRegister: vi.fn(),
    getDetail: vi.fn(),
    markRead: vi.fn(),
    update: vi.fn(),
    withdraw: vi.fn(),
  },
}));

function renderWithQuery(ui) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

const SAMPLE_CIRCULAR = {
  id: 11,
  circular_number: 'CSE/2026/001',
  title: 'Midterm Exam Guidelines',
  body: 'Line 1\nLine 2',
  category: 'examination',
  priority: 'important',
  recipient_type: 'students',
  departments: [{ id: 1, code: 'CSE', name: 'Computer Science & Engineering' }],
  effective_date: '2026-10-01',
  status: 'published',
  is_updated: true,
  updated_at: '2026-10-02T10:00:00Z',
  sender_name: 'Coord Vijay',
  recipient_count: 40,
  read_count: 12,
  is_read: false,
  revisions: [{ id: 1, revision_no: 1, edit_note: 'Initial publication', created_at: '2026-10-01T09:00:00Z' }],
};

describe('Circulars Feed & Register', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState = {
      user: { id: 1, name: 'Amara Osei', role: 'student', department_id: 1 },
      activeRole: 'student',
    };
    circularsApi.getFeed.mockResolvedValue({ data: [SAMPLE_CIRCULAR] });
    circularsApi.getDetail.mockResolvedValue({ data: SAMPLE_CIRCULAR });
    circularsApi.getMeta.mockResolvedValue({
      data: {
        departments: [
          { id: 1, code: 'CSE', name: 'Computer Science & Engineering' },
          { id: 2, code: 'ECE', name: 'Electronics & Communication Engineering' },
          { id: 3, code: 'ME', name: 'Mechanical Engineering' },
        ],
        semesters: [{ id: 1, name: 'Semester 5 (2026)' }],
      },
    });
    circularsApi.getRegister.mockResolvedValue({ data: [SAMPLE_CIRCULAR] });
    circularsApi.preview.mockResolvedValue({ data: { recipient_count: 120, department_count: 3 } });
    circularsApi.create.mockResolvedValue({ data: { ...SAMPLE_CIRCULAR, id: 12, circular_number: 'INST/2026/001' } });
  });

  it('renders student circulars feed and opens detail drawer', async () => {
    renderWithQuery(<CircularsFeedPage />);
    expect(await screen.findByText('CSE/2026/001')).toBeInTheDocument();
    expect(screen.getByText('Midterm Exam Guidelines')).toBeInTheDocument();
    expect(screen.getByText(/Updated/)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Midterm Exam Guidelines'));
    await waitFor(() => expect(circularsApi.getDetail).toHaveBeenCalledWith(11));
    expect(await screen.findByText(/Issued by:/)).toBeInTheDocument();
  });

  it('renders admin register with department filter, live recipient count, and all-dept confirmation', async () => {
    mockAuthState = {
      user: { id: 6, name: 'Admin Sunita', role: 'admin', department_id: 1 },
      activeRole: 'admin',
    };

    renderWithQuery(<CircularRegisterPage />);
    expect(await screen.findByText('Circular Register')).toBeInTheDocument();
    expect(screen.getByLabelText('Filter by department')).toBeInTheDocument();
    expect(await screen.findByText('12 / 40')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /New Circular/i }));
    expect(await screen.findByText(/Estimated recipients: 120/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Convocation Circular' } });
    fireEvent.change(screen.getByLabelText(/Body/i), { target: { value: 'All students attend.' } });
    fireEvent.click(screen.getByLabelText('All departments'));
    fireEvent.click(screen.getByRole('button', { name: 'Publish Circular' }));

    expect(await screen.findByText(/Publish to all 3 departments\?/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Publish to All/i }));
    await waitFor(() => expect(circularsApi.create).toHaveBeenCalledWith(expect.objectContaining({
      is_all_departments: true,
      confirm_all: true,
    })));
  });
});
