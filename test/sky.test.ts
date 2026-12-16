// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { angleBetween, discCorners, domePoint, skyDirection, SUN_DIAMETER, sunArcs, sunDiscAt, sunDiscs } from '../src/sky.js';
import { sunAt, sunAtLocalTime } from '../src/sun.js';
import { placeTime } from '@orizont3d/astronomy';

// A synthetic place at 46.77 N, 23.59 E, in the Bucharest time zone.
const AT: [number, number] = [23.59, 46.77], TZ = 'Europe/Bucharest';

describe('the Sun over the map', () => {
  it('puts a direction on the dome: south at the horizon is -y, the zenith is up', () => {
    const s = domePoint(0, 180, 100);
    expect(s[0]).toBeCloseTo(0, 6); expect(s[1]).toBeCloseTo(-100, 6); expect(s[2]).toBeCloseTo(0, 6);
    expect(domePoint(90, 0, 100)[2]).toBeCloseTo(100, 6);
  });

  it('draws a higher arc in June than in December, every point on the dome', () => {
    const { day, solstices } = sunArcs('2026-10-20', AT, TZ, { radius: 900 });
    const top = (a: [number, number, number][]) => Math.max(...a.map((p) => p[2]));
    expect(top(solstices[0])).toBeGreaterThan(top(day));
    expect(top(day)).toBeGreaterThan(top(solstices[1]));
    for (const p of day) expect(Math.hypot(...p)).toBeCloseTo(900, 3);
    expect(sunArcs('2026-10-20', AT, TZ, { solstices: false }).solstices).toEqual([]);
  });

  it('has a disc per daylight hour and the Sun now; no Moon on an ordinary day', () => {
    const discs = sunDiscs('2026-10-20T14:30', AT, TZ);
    const hours = discs.filter((d) => d.kind === 'hour');
    expect(hours.length).toBeGreaterThanOrEqual(9);
    expect(hours.length).toBeLessThanOrEqual(12);
    expect(hours.some((d) => d.label === '12')).toBe(true);
    expect(discs.filter((d) => d.kind === 'now')).toHaveLength(1);
    expect(discs.every((d) => d.moon === null)).toBe(true);
    expect(sunDiscs('2026-10-20T23:30', AT, TZ).filter((d) => d.kind === 'now')).toHaveLength(0);
  });

  it('strings the phases of the 2 Aug 2027 eclipse, the deepest near 12:25', () => {
    const discs = sunDiscs('2027-08-02T12:25', AT, TZ);
    const phases = discs.filter((d) => d.kind === 'phase');
    expect(phases.length).toBeGreaterThan(10);
    expect(Math.max(...phases.map((d) => d.moon?.obscured ?? 0))).toBeGreaterThan(0.35);
  });
});

describe('the Sun disc', () => {
  it('spans the Sun diameter round its direction', () => {
    const c = discCorners(135, 30), d = skyDirection(135, 30);
    for (const k of c) expect(angleBetween(k, d)).toBeCloseTo(Math.atan(Math.SQRT2 * Math.tan((SUN_DIAMETER / 2) * Math.PI / 180)) * 180 / Math.PI, 6);
    expect(angleBetween(c[0], c[2])).toBeCloseTo(SUN_DIAMETER * Math.SQRT2, 3);
  });
  it('is visible by day and not at night', () => {
    expect(sunDiscAt(placeTime('2026-06-21T13:00', TZ), AT).visible).toBe(true);
    expect(sunDiscAt(placeTime('2026-06-21T01:00', TZ), AT).visible).toBe(false);
  });
});

describe('the Sun for the shadows (from @orizont3d/astronomy)', () => {
  it('stands near the south at local solar noon and high in June', () => {
    const s = sunAtLocalTime('2026-06-21T13:25', TZ, AT);   // about solar noon at 23.59 E in summer time
    expect(Math.abs(s.azimuth - 180)).toBeLessThan(5);
    expect(s.altitude).toBeGreaterThan(60);
    expect(sunAt(placeTime('2026-06-21T13:25', TZ), AT)).toEqual(s);
  });
});
