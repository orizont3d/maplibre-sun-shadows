// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { computeShadows, unionShadows } from '../src/shadows.js';
import { shadowStep } from '../src/shadow-geometry.js';
import { areaOf, building, contains, extentOf, fc, tree } from './helpers.js';

const T = (deg: number) => Math.tan((deg * Math.PI) / 180);

describe('a cube of height h: shadow length h / tan(altitude), away from the azimuth', () => {
  // A 10 m cube, 10 m high, its south-west corner at the origin.
  const cube = fc([building(0, 0, 10, { height: 10 })]);

  it('Sun due south at 45 degrees: the shadow reaches 10 m north of the cube, nowhere else', () => {
    const r = computeShadows({ buildings: cube }, { azimuth: 180, altitude: 45 })!;
    const [w, s, e, n] = extentOf(r.union!.geometry);
    expect(n - 10).toBeCloseTo(10, 2);       // 10 / tan(45) = 10 m
    expect(w).toBeCloseTo(0, 2); expect(e).toBeCloseTo(10, 2); expect(s).toBeCloseTo(0, 2);
    expect(areaOf(r.union!.geometry)).toBeCloseTo(10 * 20, 0);
  });

  it('Sun due east at 30 degrees: 17.32 m to the west', () => {
    const r = computeShadows({ buildings: cube }, { azimuth: 90, altitude: 30 })!;
    const [w, s, e, n] = extentOf(r.union!.geometry);
    expect(-w).toBeCloseTo(10 / T(30), 2);   // 17.3205 m
    expect(e).toBeCloseTo(10, 2); expect(s).toBeCloseTo(0, 2); expect(n).toBeCloseTo(10, 2);
  });

  it('Sun in the south-west at 60 degrees: toward the north-east, 5.77 m long', () => {
    const r = computeShadows({ buildings: cube }, { azimuth: 225, altitude: 60 })!;
    const L = 10 / T(60), d = L / Math.SQRT2;   // 5.7735 m, 4.0825 m east and north
    const [w, s, e, n] = extentOf(r.union!.geometry);
    expect(e - 10).toBeCloseTo(d, 2); expect(n - 10).toBeCloseTo(d, 2);
    expect(w).toBeCloseTo(0, 2); expect(s).toBeCloseTo(0, 2);
    // The square swept diagonally: its area plus the sweep of its width across the ray.
    expect(areaOf(r.union!.geometry)).toBeCloseTo(100 + L * 10 * (Math.SQRT1_2 + Math.SQRT1_2), 0);
  });

  it('the step of one meter is 1 / tan(altitude), opposite the azimuth', () => {
    const s = shadowStep({ azimuth: 0, altitude: 45 })!;   // Sun in the north: shadow to the south
    expect(s.dx).toBeCloseTo(0, 9); expect(s.dy).toBeCloseTo(-1, 9);
  });
});

describe('the Sun down: no shadows, never infinite ones', () => {
  const cube = fc([building(0, 0, 10, { height: 10 })]);
  it('is null under the horizon, at the horizon and under the default 2 degrees', () => {
    for (const altitude of [-20, -0.5, 0, 1, 2]) expect(computeShadows({ buildings: cube }, { azimuth: 180, altitude })).toBeNull();
    expect(shadowStep({ azimuth: 180, altitude: 0 })).toBeNull();
    expect(computeShadows({ buildings: cube }, { azimuth: Number.NaN, altitude: 30 })).toBeNull();
  });
  it('casts a long but finite shadow just over minAltitude, and caps it with maxLength', () => {
    const low = computeShadows({ buildings: cube }, { azimuth: 180, altitude: 1 }, { minAltitude: 0 })!;
    const n = extentOf(low.union!.geometry)[3];
    expect(Number.isFinite(n)).toBe(true);
    expect(n - 10).toBeCloseTo(10 / T(1), 0);   // 572.9 m
    const capped = computeShadows({ buildings: cube }, { azimuth: 180, altitude: 1 }, { minAltitude: 0, maxLength: 100 })!;
    expect(extentOf(capped.union!.geometry)[3] - 10).toBeCloseTo(100, 2);
  });
});

describe('heights: null over wrong', () => {
  it('skips a building with no known height; reads render_height and min_height like a fill-extrusion', () => {
    const r = computeShadows({ buildings: fc([building(0, 0, 10, {}), building(30, 0, 10, { height: 'n/a' }), building(60, 0, 10, { render_height: 10 })]) }, { azimuth: 180, altitude: 45 })!;
    expect(r.skipped).toBe(2);
    expect(r.casters.features).toHaveLength(1);
    expect(r.casters.features[0].properties).toMatchObject({ kind: 'building', height: 10, id: 2 });
  });
  it('a raised block (base 20 m, top 30 m) casts a shadow detached from its foot', () => {
    const r = computeShadows({ buildings: fc([building(0, 0, 10, { height: 30, min_height: 20 })]) }, { azimuth: 180, altitude: 45 })!;
    const g = r.union!.geometry;
    expect(contains(g, 5, 5)).toBe(false);    // the ground under it is lit
    expect(contains(g, 5, 25)).toBe(true);    // between 20 and 40 m north
    const [, s, , n] = extentOf(g);
    expect(s).toBeCloseTo(20, 2); expect(n).toBeCloseTo(40, 2);
  });
  it('a custom height reader', () => {
    const r = computeShadows({ buildings: fc([building(0, 0, 10, { floors: 4 })]) }, { azimuth: 180, altitude: 45 }, { buildingHeight: (p) => Number(p?.floors) * 3 })!;
    expect(extentOf(r.union!.geometry)[3] - 10).toBeCloseTo(12, 2);
  });
  it('a courtyard gets light: the hole of a ring building is not all in shadow', () => {
    const outer = building(0, 0, 40, { height: 6 });
    outer.geometry.coordinates.push(building(10, 10, 20, {}).geometry.coordinates[0].slice().reverse());
    const r = computeShadows({ buildings: fc([outer]) }, { azimuth: 180, altitude: 45 })!;
    expect(contains(r.union!.geometry, 20, 12)).toBe(true);    // within 6 m of the south wall: shaded
    expect(contains(r.union!.geometry, 20, 25)).toBe(false);   // the rest of the courtyard: lit
  });
});

describe('trees', () => {
  it('a crown of radius 3 at 10 m: an ellipse centered (10 - 3) / tan(altitude) away, r / sin(altitude) long', () => {
    const r = computeShadows({ trees: fc([tree(0, 0, { height: 10, crown_radius: 3 })]) }, { azimuth: 180, altitude: 45 }, { crownSegments: 64 })!;
    const [w, s, e, n] = extentOf(r.union!.geometry);
    expect((s + n) / 2).toBeCloseTo(7, 1);
    expect((n - s) / 2).toBeCloseTo(3 / Math.sin(Math.PI / 4), 1);
    expect((e - w) / 2).toBeCloseTo(3, 1);
    expect(r.casters.features[0].properties.kind).toBe('tree');
  });
  it('skips a tree with no crown, reads crown_diameter', () => {
    const r = computeShadows({ trees: fc([tree(0, 0, { height: 10 }), tree(20, 0, { height: 10, crown_diameter: 6 })]) }, { azimuth: 180, altitude: 45 })!;
    expect(r.skipped).toBe(1);
    expect(r.casters.features).toHaveLength(1);
  });
});

describe('the union of the shadows', () => {
  it('two buildings whose shadows overlap: one polygon, overlap counted once', () => {
    const r = computeShadows({ buildings: fc([building(0, 0, 10, { height: 10 }), building(5, 0, 10, { height: 10 })]) }, { azimuth: 180, altitude: 45 })!;
    expect(r.casters.features).toHaveLength(2);
    expect(r.union!.geometry.coordinates).toHaveLength(1);
    expect(areaOf(r.union!.geometry)).toBeCloseTo(15 * 20, 0);
    expect(r.casters.features.reduce((s, f) => s + areaOf(f.geometry), 0)).toBeCloseTo(2 * 200, 0);
  });
  it('apart, they stay two polygons; a tree and a building merge', () => {
    const r = computeShadows({ buildings: fc([building(0, 0, 10, { height: 10 }), building(100, 0, 10, { height: 10 })]), trees: fc([tree(5, 16, { height: 8, crown_radius: 3 })]) }, { azimuth: 180, altitude: 45 })!;
    expect(r.union!.geometry.coordinates).toHaveLength(2);
    expect(r.union!.properties.count).toBe(3);
  });
  it('unionShadows of nothing is null', () => {
    expect(unionShadows([])).toBeNull();
    expect(computeShadows({ buildings: fc([]) }, { azimuth: 180, altitude: 45 })!.union).toBeNull();
  });
});
