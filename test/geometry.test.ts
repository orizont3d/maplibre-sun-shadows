// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The geometry helpers on their own: one building's shadow pieces, one crown's ellipse, the distance on the sphere.
import { describe, expect, it } from 'vitest';
import { crownShadow, distanceMeters, EARTH_RADIUS_M, ringArea, shadowPieces, shadowStep, type XY } from '../src/index.js';

const square = (x: number, y: number, s: number): XY[] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
const extent = (pieces: XY[][][]) => {
  const pts = pieces.flat(2);
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
};

describe('shadowPieces', () => {
  const south45 = shadowStep({ azimuth: 180, altitude: 45 })!;   // 1 m north per meter of height
  it('a prism: the roof moved along the step plus a quad per edge, closed counter-clockwise rings', () => {
    const p = shadowPieces([square(0, 0, 10)], 10, 0, south45);
    expect(extent(p)[3]).toBeCloseTo(20, 9);
    for (const piece of p) {
      const ring = piece[0]!;
      expect(ring[0]).toEqual(ring.at(-1));
      expect(ringArea(ring)).toBeGreaterThan(0);
    }
  });
  it('a raised base starts the shadow away from the wall', () => {
    const p = shadowPieces([square(0, 0, 10)], 10, 4, south45);
    expect(extent(p)[1]).toBeCloseTo(4, 9);
    expect(extent(p)[3]).toBeCloseTo(20, 9);
  });
  it('the reach is capped at maxLength', () => {
    const low = shadowStep({ azimuth: 180, altitude: 2 })!;
    expect(extent(shadowPieces([square(0, 0, 10)], 30, 0, low, 100))[3]).toBeCloseTo(110, 6);
  });
  it('nothing for a degenerate building: no ring, a height not above the base, a negative base', () => {
    expect(shadowPieces([], 10, 0, south45)).toEqual([]);
    expect(shadowPieces([[[0, 0], [1, 1]]], 10, 0, south45)).toEqual([]);
    expect(shadowPieces([square(0, 0, 10)], 5, 5, south45)).toEqual([]);
    expect(shadowPieces([square(0, 0, 10)], 5, -1, south45)).toEqual([]);
  });
});

describe('crownShadow', () => {
  const step = shadowStep({ azimuth: 180, altitude: 30 })!;
  it('an ellipse: the radius across, radius / sin(altitude) along, centered where the center\'s ray meets the ground', () => {
    const e = crownShadow(0, 0, 10, 3, step, Infinity, 64);
    expect(e[0]).toEqual(e.at(-1));
    expect(ringArea(e)).toBeGreaterThan(0);
    const xs = e.map((p) => p[0]), ys = e.map((p) => p[1]);
    expect((Math.max(...xs) - Math.min(...xs)) / 2).toBeCloseTo(3, 1);
    expect((Math.max(...ys) - Math.min(...ys)) / 2).toBeCloseTo(3 / Math.sin(Math.PI / 6), 1);
    expect((Math.max(...ys) + Math.min(...ys)) / 2).toBeCloseTo(7 / Math.tan(Math.PI / 6), 1);
  });
  it('empty with the Sun down (no step) or without a size', () => {
    expect(crownShadow(0, 0, 10, 3, null)).toEqual([]);
    expect(crownShadow(0, 0, 0, 3, step)).toEqual([]);
    expect(crownShadow(0, 0, 10, 0, step)).toEqual([]);
  });
});

describe('distanceMeters', () => {
  it('great circles on the sphere MapLibre uses', () => {
    expect(distanceMeters([0, 0], [0, 0])).toBe(0);
    expect(distanceMeters([23.6, 46], [23.6, 47])).toBeCloseTo((EARTH_RADIUS_M * Math.PI) / 180, 3);
    expect(distanceMeters([0, 0], [180, 0])).toBeCloseTo(Math.PI * EARTH_RADIUS_M, 3);
    expect(distanceMeters([10, 45], [11, 46])).toBeCloseTo(distanceMeters([11, 46], [10, 45]), 9);
  });
});
