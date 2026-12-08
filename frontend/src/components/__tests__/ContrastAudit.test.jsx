import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import Button from '../ui/Button.jsx';
import { parseTokens, evaluateContrastPairs } from '../../../../scripts/check-contrast.mjs';

describe('WCAG Contrast Audit & Button Variants', () => {
  it('passes WCAG 2.1 contrast (>=4.5:1 text, >=3.0:1 UI) for all token pairs and states', () => {
    const tokensCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/styles/tokens.css'),
      'utf-8'
    );
    const tokens = parseTokens(tokensCss);
    const results = evaluateContrastPairs(tokens);

    const failures = results.filter((r) => !r.pass);
    expect(failures).toEqual([]);
    expect(results.length).toBeGreaterThanOrEqual(25);
  });

  it('renders all Button variants (primary, secondary, text, danger, active, disabled)', () => {
    render(
      <div>
        <Button variant="primary">Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="text">Text Action</Button>
        <Button variant="danger">Danger</Button>
        <Button active>Selected</Button>
        <Button disabled>Disabled</Button>
      </div>
    );

    expect(screen.getByRole('button', { name: 'Primary' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Secondary' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Text Action' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Danger' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Selected' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Disabled' })).toBeDisabled();
  });
});
