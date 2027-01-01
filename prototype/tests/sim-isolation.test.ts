import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';

const simDir = resolve(import.meta.dirname, '../src/sim');
const files = readdirSync(simDir, { recursive: true })
  .map(String)
  .filter((f) => f.endsWith('.ts'));
const read = (f: string) => readFileSync(join(simDir, f), 'utf8');
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

function importsOf(source: string): string[] {
  const found = source.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g);
  return [...found].map((m) => m[1]!);
}

/** The only things race logic may load: its own files and the physics package. */
function isAllowed(file: string, spec: string): boolean {
  if (spec === '@dimforge/rapier3d-deterministic-compat') return true;
  return spec.startsWith('.') && resolve(simDir, file, '..', spec).startsWith(simDir + '/');
}

test('the checker itself rejects display imports', () => {
  expect(isAllowed('race.ts', '../view/scene.ts')).toBe(false);
  expect(isAllowed('race.ts', '../ui/hud.ts')).toBe(false);
  expect(isAllowed('race.ts', 'three')).toBe(false);
  expect(isAllowed('race.ts', './track.ts')).toBe(true);
});

test('race logic never imports display code', () => {
  expect(files.length).toBeGreaterThan(0);
  const bad = files.flatMap((f) =>
    importsOf(read(f)).filter((spec) => !isAllowed(f, spec)).map((spec) => `${f} -> ${spec}`),
  );
  expect(bad).toEqual([]);
});

test('race logic avoids math and globals that differ between machines', () => {
  const banned =
    /Math\.(sin|cos|tan|asin|acos|atan|atan2|pow|exp|log|hypot|cbrt|random)\b|\*\*|Date\.now|performance\.|\b(window|document)\./g;
  const bad = files.flatMap((f) =>
    [...stripComments(read(f)).matchAll(banned)].map((m) => `${f}: ${m[0]}`),
  );
  expect(bad).toEqual([]);
});
