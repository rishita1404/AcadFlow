import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import LandingPage from '../LandingPage.jsx';
import AppRouter from '../../app/router.jsx';
import * as AuthContextModule from '../../app/AuthContext.jsx';

let observerCallback = null;

describe('LandingPage & Root Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observerCallback = null;
    window.IntersectionObserver = vi.fn().mockImplementation((cb) => {
      observerCallback = cb;
      return {
        observe: vi.fn(),
        unobserve: vi.fn(),
        disconnect: vi.fn(),
      };
    });
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });

  it('renders semantic landmarks, all six features in DOM, roles table, and disclaimer', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();

    expect(screen.getAllByText(/01 \/ 06/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/06 \/ 06/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText(/Course project, Full Stack AI Engineering\. Demo data only\. No real student records\./i)).toBeInTheDocument();
  });

  it('updates active index and data-pos when triggers intersect, and handles rail clicks', () => {
    const { container } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    // Initial hero state -> hero-0..hero-5
    const cards = container.querySelectorAll('.cf-stage .cf-card');
    expect(cards.length).toBe(6);
    expect(cards[0]).toHaveAttribute('data-pos', 'hero-0');
    expect(cards[5]).toHaveAttribute('data-pos', 'hero-5');

    // Trigger feature 03 (index 2)
    const trigger2 = container.querySelector('[data-trigger-idx="2"]');
    act(() => {
      observerCallback([{ isIntersecting: true, target: trigger2 }]);
    });

    expect(cards[0]).toHaveAttribute('data-pos', '-2');
    expect(cards[1]).toHaveAttribute('data-pos', '-1');
    expect(cards[2]).toHaveAttribute('data-pos', '0');
    expect(cards[3]).toHaveAttribute('data-pos', '1');
    expect(cards[4]).toHaveAttribute('data-pos', '2');
    expect(cards[5]).toHaveAttribute('data-pos', 'hidden');

    // Rail tick click updates active tick aria-current
    const tick04 = screen.getByRole('button', { name: /Jump to feature 04/i });
    tick04.scrollIntoView = vi.fn();
    fireEvent.click(tick04);
    expect(tick04).toHaveAttribute('aria-current', 'step');
    expect(cards[3]).toHaveAttribute('data-pos', '0');
  });

  it('renders reduced-motion stacked fallback, aria-hidden cards, and /login links', () => {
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

    expect(container.querySelector('.cf-stage')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('.landing-reduced-row').length).toBe(6);
  });

  it('redirects a signed-in user visiting / to their dashboard', () => {
    window.history.pushState({}, '', '/');
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      isLoggedIn: true,
      activeRole: 'student',
      user: { id: 1, name: 'Amara', role: 'student' },
      permissions: { duties: ['student'], allowed_roles: ['student'] },
      login: vi.fn(),
      logout: vi.fn(),
      switchRole: vi.fn(),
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
