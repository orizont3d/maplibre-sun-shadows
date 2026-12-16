// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import type { Feature, Polygon, Position } from 'geojson';
import { shadeAlong } from '../src/shade-along.js';
import { computeShadows } from '../src/shadows.js';
import { building, fc, frame, square } from './helpers.js';

const line = (...pts: [number, number][]): Position[] => pts.map((p) => frame.toLngLat(p));
const poly = (x: number, y: number, side: number): Feature<Polygon> => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [square(x, y, side)] } });

describe('shadeAlong: the share of a line in shadow', () => {
  it('a 100 m street with a 40 m shadow over its middle: 40 %', () => {
    const r = shadeAlong(line([0, 5], [100, 5]), poly(30, 0, 40))!;
    expect(r.length).toBeCloseTo(100, 3);
    expect(r.shaded).toBeCloseTo(40, 3);
    expect(r.fraction).toBeCloseTo(0.4, 5);
  });

  it('overlapping shadows count once; separate ones add up', () => {
    const both = { type: 'FeatureCollection' as const, features: [poly(10, 0, 30), poly(20, 0, 30), poly(70, 0, 10)] };
    const r = shadeAlong(line([0, 5], [100, 5]), both)!;
    expect(r.shaded).toBeCloseTo(40 + 10, 3);   // 10..50 and 70..80
  });

  it('a hole in a shadow is lit', () => {
    const p = poly(0, 0, 100);
    p.geometry.coordinates.push(square(40, 0.5, 20).slice().reverse());   // a hole 40..60 across the line
    expect(shadeAlong(line([0, 5], [100, 5]), p)!.shaded).toBeCloseTo(80, 3);
  });

  it('a bent line, a MultiLineString, a line wholly in sun or wholly in shade', () => {
    const sh = poly(0, 0, 20);
    const bent = shadeAlong(line([10, -10], [10, 10], [30, 10]), sh)!;   // 10 m in, then 10 of 20 m in
    expect(bent.length).toBeCloseTo(40, 3);
    expect(bent.shaded).toBeCloseTo(20, 3);
    const multi = shadeAlong({ type: 'MultiLineString', coordinates: [line([0, 5], [10, 5]), line([50, 5], [60, 5])] }, sh)!;
    expect(multi.fraction).toBeCloseTo(0.5, 5);
    expect(shadeAlong(line([50, 50], [60, 60]), sh)!.fraction).toBe(0);
    expect(shadeAlong(line([5, 5], [15, 15]), sh)!.fraction).toBeCloseTo(1, 9);
  });

  it('null with no shadows (the Sun down), fraction null for a line of no length', () => {
    expect(shadeAlong(line([0, 5], [100, 5]), null)).toBeNull();
    expect(shadeAlong(line([3, 3], [3, 3]), poly(0, 0, 10))).toEqual({ length: 0, shaded: 0, fraction: null });
  });

  it('a street north of a row of buildings, the Sun in the south at 45 degrees: shaded where the buildings stand', () => {
    // Two 20 m wide blocks 12 m high with a 20 m gap; the street runs 6 m north of them.
    const blocks = fc([building(0, -20, 20, { height: 12 }), building(40, -20, 20, { height: 12 })]);
    const shadows = computeShadows({ buildings: blocks }, { azimuth: 180, altitude: 45 });
    const r = shadeAlong(line([0, 6], [60, 6]), shadows)!;
    expect(r.shaded).toBeCloseTo(40, 2);
    expect(r.fraction).toBeCloseTo(2 / 3, 4);
    // Lower Sun, longer shadows: still the same street share (the sides are parallel to the ray); higher Sun: none.
    expect(shadeAlong(line([0, 6], [60, 6]), computeShadows({ buildings: blocks }, { azimuth: 180, altitude: 70 }))!.fraction).toBe(0);
  });
});
