import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The keyboard focus ring must reach 3:1 on every surface it appears on (WCAG 2.2, 1.4.11 non-text contrast).
const css = readFileSync(join(__dirname, '..', '..', 'app', 'globals.css'), 'utf8');
const token = (name: string): string => {
  const m = new RegExp(String.raw`--color-${name}:\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!m) throw new Error(`token --color-${name} not found`);
  return m[1];
};
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe('keyboard focus ring contrast', () => {
  it('the ring is at least 3:1 on the light surfaces: card, page and muted fill', () => {
    for (const surface of ['surface', 'background', 'muted']) expect(contrast(token('ring'), token(surface))).toBeGreaterThanOrEqual(3);
  });

  it('the ring inside the dark sidebar is at least 3:1 on the sidebar and on its hover and active row', () => {
    for (const surface of ['sidebar', 'sidebar-hover']) expect(contrast(token('ring-on-dark'), token(surface))).toBeGreaterThanOrEqual(3);
  });

  it('re-defines the ring inside a dark surface, so every focus rule picks it up', () => {
    expect(css).toMatch(/\[data-surface=['"]dark['"]\]\s*\{[^}]*--color-ring:\s*var\(--color-ring-on-dark\)/);
  });
});
