import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PressureCell, PressureDayDrawer } from '../PressureHeatmap.jsx';

describe('PressureHeatmap PRD Module F', () => {
  it('renders level icon and label in cell without showing raw score', () => {
    const day = {
      date: '2026-12-10',
      day_type: 'working',
      holiday_label: null,
      level: 2,
      level_label: 'medium',
      score: 4.0,
      must_attend: true,
      class_count: 2,
      deadline_count: 1,
      breakdown: [
        { kind: 'due_today', points: 2, label: 'Graph Algorithms Lab File due today', course: 'CS504' },
        { kind: 'due_soon', points: 1, label: 'Assignment due in 2 days (2 x 0.5)', course: 'CS503' },
        { kind: 'must_attend', points: 1, label: 'Must attend: CS503 buffer is 1 and 2 classes today', course: 'CS503' },
      ],
      classes: [{ course: 'CS503', start: '10:00', end: '11:00' }],
      deadlines: [
        {
          id: 8,
          course: 'CS504',
          title: 'Graph Algorithms Lab File',
          kind: 'lab file',
          due_at: '2026-12-10T12:00:00+00:00',
          status: 'not_submitted',
          source: 'assignment',
        },
      ],
    };

    render(
      <PressureCell
        day={day}
        isToday={false}
        isSelected={false}
        onSelect={vi.fn()}
        buttonRef={() => {}}
        onKeyDown={vi.fn()}
      />
    );

    expect(screen.getByText('▲ Medium')).toBeDefined();
    expect(screen.getByText('Must attend')).toBeDefined();
    expect(screen.getByText('1 due')).toBeDefined();
    // Raw score must NOT appear inside the cell
    expect(screen.queryByText('4.0')).toBeNull();
    expect(screen.queryByText('4/100')).toBeNull();
  });

  it('renders receipt breakdown lines that sum to the total in PressureDayDrawer', () => {
    const day = {
      date: '2026-12-10',
      day_type: 'working',
      holiday_label: null,
      level: 2,
      level_label: 'medium',
      score: 4,
      must_attend: true,
      class_count: 2,
      deadline_count: 1,
      breakdown: [
        { kind: 'due_today', points: 2, label: 'Graph Algorithms Lab File due today', course: 'CS504' },
        { kind: 'due_soon', points: 1, label: 'SRS Review due in 2 days (2 x 0.5)', course: 'CS505' },
        { kind: 'must_attend', points: 1, label: 'Must attend: CS503 buffer is 1, 2 classes today', course: 'CS503' },
      ],
      classes: [
        { course: 'CS503', start: '10:00', end: '11:00' },
        { course: 'CS504', start: '11:15', end: '12:15' },
      ],
      deadlines: [
        {
          id: 8,
          course: 'CS504',
          title: 'Graph Algorithms Lab File',
          kind: 'lab file',
          due_at: '2026-12-10T12:00:00+00:00',
          status: 'not_submitted',
          source: 'assignment',
        },
      ],
    };

    render(
      <MemoryRouter>
        <PressureDayDrawer day={day} onClose={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText('Graph Algorithms Lab File due today')).toBeDefined();
    expect(screen.getByText('SRS Review due in 2 days')).toBeDefined();
    expect(screen.getByText('Must attend: CS503 buffer is 1, 2 classes today')).toBeDefined();
    expect(screen.queryByText('+2')).toBeNull();
    expect(screen.queryByText('Total')).toBeNull();
    expect(screen.getByText('Classes today')).toBeDefined();
    expect(screen.getByText('Due today')).toBeDefined();
    expect(screen.getByText('View task →')).toBeDefined();
  });
});
