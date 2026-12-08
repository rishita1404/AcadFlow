#!/usr/bin/env node
/**
 * AcadFlow – WCAG 2.1 contrast checker driven directly from tokens.css
 * Run: node scripts/check-contrast.mjs
 * Fails with exit code 1 if any text pair < 4.5:1 or UI boundary < 3.0:1.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tokensPath = path.resolve(__dirname, '../frontend/src/styles/tokens.css');

export function parseTokens(cssText) {
  const tokens = {};
  const re = /(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g;
  let m;
  while ((m = re.exec(cssText)) !== null) {
    tokens[m[1]] = m[2].toUpperCase();
  }
  return tokens;
}

function relativeLuminance(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const toLinear = (c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(hex1, hex2) {
  const L1 = relativeLuminance(hex1);
  const L2 = relativeLuminance(hex2);
  const lighter = Math.max(L1, L2);
  const darker = Math.min(L1, L2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function blendRgba(fgHex, alpha, bgHex) {
  const parse = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const [fr, fg, fb] = parse(fgHex);
  const [br, bg, bb] = parse(bgHex);
  const r = Math.round(fr * alpha + br * (1 - alpha));
  const g = Math.round(fg * alpha + bg * (1 - alpha));
  const b = Math.round(fb * alpha + bb * (1 - alpha));
  return '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function evaluateContrastPairs(tokens) {
  const t = (name) => {
    if (!tokens[name]) throw new Error(`Missing token ${name}`);
    return tokens[name];
  };

  const pairs = [
    // Core text
    [t('--text'), t('--bg'), 'Core: --text on --bg', 'text'],
    [t('--text'), t('--surface'), 'Core: --text on --surface', 'text'],
    [t('--text-muted'), t('--bg'), 'Core: --text-muted on --bg', 'text'],
    [t('--text-muted'), t('--surface'), 'Core: --text-muted on --surface', 'text'],
    [t('--ink-900'), t('--bg'), 'Core: --ink-900 on --bg', 'text'],
    [t('--ink-900'), t('--surface'), 'Core: --ink-900 on --surface', 'text'],

    // Button variants & states
    [t('--on-dark'), t('--accent'), 'Button primary default: --on-dark on --accent', 'text'],
    [t('--on-dark'), t('--accent-hover'), 'Button primary hover: --on-dark on --accent-hover', 'text'],
    [t('--text'), t('--surface'), 'Button secondary default: --text on --surface', 'text'],
    [t('--ink-900'), t('--bg'), 'Button secondary hover: --ink-900 on --bg', 'text'],
    [t('--accent'), t('--surface'), 'Button text default: --accent on --surface', 'text'],
    [t('--accent-hover'), t('--bg'), 'Button text hover: --accent-hover on --bg', 'text'],
    [t('--text-muted'), t('--surface'), 'Button ghost default: --text-muted on --surface', 'text'],
    [t('--crit-fg'), t('--crit-bg'), 'Button danger default: --crit-fg on --crit-bg', 'text'],
    [t('--on-dark'), t('--crit-fg'), 'Button danger hover: --on-dark on --crit-fg', 'text'],
    [t('--on-dark'), t('--ink-900'), 'Button active/selected: --on-dark on --ink-900', 'text'],
    [t('--on-dark'), t('--ink-800'), 'Button active hover: --on-dark on --ink-800', 'text'],

    // Tabs & Segmented controls
    [t('--on-dark'), t('--accent'), 'Tabs active: --on-dark on --accent', 'text'],
    [t('--text-muted'), t('--bg'), 'Tabs inactive: --text-muted on --bg', 'text'],

    // Sidebar states (AppShell)
    [t('--on-dark'), t('--ink-900'), 'Sidebar active text: --on-dark on --ink-900', 'text'],
    [blendRgba(t('--on-dark'), 0.82, t('--ink-900')), t('--ink-900'), 'Sidebar inactive text (82%): on --ink-900', 'text'],
    [blendRgba(t('--sand'), 0.85, t('--ink-900')), t('--ink-900'), 'Sidebar section label (85%): --sand on --ink-900', 'text'],
    [t('--on-dark'), blendRgba(t('--accent'), 0.42, t('--ink-900')), 'Sidebar selected item: --on-dark on blended active bg', 'text'],

    // Status badges & chips
    [t('--ok-fg'), t('--ok-bg'), 'Badge Safe: --ok-fg on --ok-bg', 'text'],
    [t('--watch-fg'), t('--watch-bg'), 'Badge Watch: --watch-fg on --watch-bg', 'text'],
    [t('--risk-fg'), t('--risk-bg'), 'Badge At risk: --risk-fg on --risk-bg', 'text'],
    [t('--crit-fg'), t('--crit-bg'), 'Badge Needs support: --crit-fg on --crit-bg', 'text'],
    [t('--nodata-fg'), t('--nodata-bg'), 'Badge No data: --nodata-fg on --nodata-bg', 'text'],

    // DataTable states
    [t('--text-muted'), t('--bg'), 'Table sticky header: --text-muted on --bg', 'text'],
    [t('--text'), t('--surface'), 'Table row default: --text on --surface', 'text'],
    [t('--text'), t('--bg'), 'Table row hover: --text on --bg', 'text'],

    // UI boundaries (3.0:1 minimum)
    [t('--accent'), t('--bg'), 'UI focus ring: --accent on --bg', 'ui'],
    [t('--accent'), t('--surface'), 'UI focus ring: --accent on --surface', 'ui'],
    [t('--crit-fg'), t('--surface'), 'UI danger border: --crit-fg on --surface', 'ui'],
    [t('--ink-900'), t('--bg'), 'UI active chip border: --ink-900 on --bg', 'ui'],
  ];

  return pairs.map(([fg, bg, name, type]) => {
    const ratio = contrastRatio(fg, bg);
    const min = type === 'text' ? 4.5 : 3.0;
    return { name, fg, bg, type, ratio, min, pass: ratio >= min };
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const css = fs.readFileSync(tokensPath, 'utf-8');
  const tokens = parseTokens(css);
  const results = evaluateContrastPairs(tokens);
  let failed = false;

  console.log('\nAcadFlow WCAG 2.1 Contrast Audit (from tokens.css)\n' + '─'.repeat(72));
  for (const r of results) {
    if (!r.pass) failed = true;
    const marker = r.pass ? '✅' : '❌';
    console.log(`${marker} ${r.name.padEnd(50)} ${r.ratio.toFixed(2).padStart(5)}:1 (min ${r.min}:1)`);
  }
  console.log('─'.repeat(72));
  if (failed) {
    console.error('\n❌ Contrast audit FAILED.\n');
    process.exit(1);
  } else {
    console.log(`\n✅ All ${results.length} contrast checks passed.\n`);
  }
}
