// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..', 'src');
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : []; });
const imports = (text: string) => [...text.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] ?? m[2]);

const DECLARED = [/^maplibre-gl$/, /^three$/, /^geojson$/, /^polygon-clipping$/, /^@orizont3d\/astronomy$/, /^@orizont3d\/maplibre-three-models$/];
const RELATIVE = /^\.\.?\/[\w./-]+\.js$/;

describe('package boundary', () => {
  it('src imports only its own files and the declared dependencies', () => {
    const bad: string[] = [];
    for (const f of files(SRC)) for (const spec of imports(readFileSync(f, 'utf8'))) if (!RELATIVE.test(spec) && !DECLARED.some((r) => r.test(spec))) bad.push(`${relative(SRC, f)}: ${spec}`);
    expect(bad).toEqual([]);
  });

  it('the core entry never loads three (only ./three does)', () => {
    const bad: string[] = [];
    for (const f of files(SRC).filter((p) => !relative(SRC, p).startsWith('three'))) for (const spec of imports(readFileSync(f, 'utf8'))) if (/^three$|maplibre-three-models|\/three\//.test(spec)) bad.push(`${relative(SRC, f)}: ${spec}`);
    expect(bad).toEqual([]);
  });

  it('src keeps no local paths, app storage or long dashes', () => {
    for (const f of files(SRC)) {
      const text = readFileSync(f, 'utf8');
      expect(text).not.toMatch(/\/home\/|localStorage|\u2013|\u2014/);
    }
  });
});
