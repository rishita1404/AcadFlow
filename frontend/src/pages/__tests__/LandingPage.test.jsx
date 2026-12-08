import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import LandingPage from '../LandingPage.jsx';
import AppRouter from '../../app/router.jsx';
import * as AuthContextModule from '../../app/AuthContext.jsx';

describe('LandingPage & Root Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.IntersectionObserver = vi.fn().mockImplementation(() => ({
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    }));
  });

  it('renders semantic landmarks, six numbered features, role tabs, and closing copy', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();

    expect(screen.getByText(/01 \/ 06/)).toBeInTheDocument();
    expect(screen.getByText(/06 \/ 06/)).toBeInTheDocument();
    expect(screen.getAllByText(/DL and ML count as present only when marked absent/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Course project, Full Stack AI Engineering\. Demo data only\. No real student records\./i)).toBeInTheDocument();

    // Role tabs switch capabilities
    const facultyTab = screen.getByRole('tab', { name: 'Faculty' });
    fireEvent.click(facultyTab);
    expect(facultyTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Mentee Leave Inbox')).toBeInTheDocument();
  });

  it('links every Sign in button to /login and marks decorative 3D aria-hidden', () => {
    const { container } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    const signInLinks = screen.getAllByRole('link', { name: /Sign in/i });
    expect(signInLinks.length).toBeGreaterThanOrEqual(3);
    signInLinks.forEach((link) => {
      expect(link).toHaveAttribute('href', '/login');
    });

    const hiddenVisuals = container.querySelectorAll('.iso-stage[aria-hidden="true"], .scene-frame[aria-hidden="true"]');
    expect(hiddenVisuals.length).toBe(7);
  });

  it('redirects a signed-in user visiting / to their dashboard', () => {
    window.history.pushState({}, '', '/');
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isLoggedIn: true,
      activeRole: 'student',
      user: { id: 1, name: 'Amara Osei', role: 'student' },
      permissions: { duties: ['student'], allowed_roles: ['student'] },
      switchRole: vi.fn(),
      logout: vi.fn(),
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AppRouter />
      </QueryClientProvider>
    );
    expect(window.location.pathname).toBe('/student/home');
  });
});
