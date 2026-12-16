// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The shadow of one caster on flat ground, in local meters (x east, y north). A building is its footprint swept along
// the shadow's direction from its base to its top (height / tan(altitude) meters away from the Sun): the footprint
// at both ends and one quad per wall edge, whose union is the shadow. A tree is its crown, a sphere whose shadow is an
// ellipse along the ray. No terrain, no light through the leaves, no penumbra.
import type { XY } from './geo.js';

const RAD = Math.PI / 180;

/** The Sun's direction: azimuth in degrees clockwise from north (0..360), altitude in degrees above the horizon. */
export interface SunPosition {
  /** Degrees clockwise from north, 0..360. */
  azimuth: number;
  /** Degrees above the horizon. */
  altitude: number
}

/** Meters east / north of shadow cast by one meter of height, away from the Sun; null when the Sun is at or under
 *  `minAltitude` (no shadows, never infinite ones). */
export function shadowStep(sun: SunPosition, minAltitude = 0): { dx: number; dy: number } | null {
  if (!Number.isFinite(sun.azimuth) || !(sun.altitude > minAltitude) || !(sun.altitude < 90 + 1e-9)) return null;
  const length = 1 / Math.tan(sun.altitude * RAD), a = (sun.azimuth + 180) * RAD;
  return { dx: Math.sin(a) * length, dy: Math.cos(a) * length };
}

/** The signed area of a ring (positive when counter-clockwise). */
export function ringArea(p: readonly XY[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; a += x0 * y1 - x1 * y0; }
  return a / 2;
}

/** The same ring wound counter-clockwise (positive area). */
export const ccw = (p: XY[]): XY[] => (ringArea(p) < 0 ? [...p].reverse() : p);

const open = (ring: readonly XY[]): XY[] => (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : [...ring]);
const close = (ring: XY[]): XY[] => [...ring, ring[0]];

/** Caps an offset to `maxLength` meters. */
function capped(ox: number, oy: number, maxLength: number): XY {
  const len = Math.hypot(ox, oy);
  return len > maxLength ? [(ox * maxLength) / len, (oy * maxLength) / len] : [ox, oy];
}

/**
 * The pieces of one building's shadow: polygons (closed rings, the first the outer one) whose union is the shadow of
 * a prism standing from `base` to `height` meters over the polygon `rings` (outer ring, then holes). The footprint
 * moved to the base's shadow and to the roof's, plus one quad per edge of every ring. Its reach capped at `maxLength`.
 */
export function shadowPieces(rings: readonly (readonly XY[])[], height: number, base: number, step: { dx: number; dy: number }, maxLength = Infinity): XY[][][] {
  const rs = rings.map(open).filter((r) => r.length >= 3);
  if (!rs.length || !(height > base) || !(base >= 0)) return [];
  const [tx, ty] = capped(step.dx * height, step.dy * height, maxLength);
  const [bx, by] = capped(step.dx * base, step.dy * base, maxLength);
  const at = (r: XY[], ox: number, oy: number) => r.map(([x, y]) => [x + ox, y + oy] as XY);
  const out: XY[][][] = [rs.map((r) => close(at(r, bx, by))), rs.map((r) => close(at(r, tx, ty)))];
  for (const r of rs) {
    const lo = at(r, bx, by), hi = at(r, tx, ty);
    for (let i = 0; i < r.length; i++) {
      const j = (i + 1) % r.length;
      const q: XY[] = [lo[i], lo[j], hi[j], hi[i]];
      if (Math.abs(ringArea(q)) > 1e-9) out.push([close(ccw(q))]);
    }
  }
  return out;
}

/**
 * A crown's shadow on flat ground: the crown a sphere of `radius` whose center stands at height minus radius over the
 * foot (x, y); its shadow an ellipse along the ray (radius across, radius / sin(altitude) along), centered where the
 * center's ray meets the ground. `n` points, counter-clockwise, closed; empty without a step or a size.
 */
export function crownShadow(x: number, y: number, height: number, radius: number, step: { dx: number; dy: number } | null, maxLength = Infinity, n = 16): XY[] {
  if (!step || !(height > 0) || !(radius > 0)) return [];
  const hc = Math.max(radius, height - radius);
  const [ox, oy] = capped(step.dx * hc, step.dy * hc, maxLength);
  const k = Math.hypot(step.dx, step.dy), sinAlt = 1 / Math.sqrt(1 + k * k);
  const ux = k > 1e-9 ? step.dx / k : 1, uy = k > 1e-9 ? step.dy / k : 0;
  const along = Math.min(radius / sinAlt, maxLength / 2), across = radius;
  const pts: XY[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, a = Math.cos(t) * along, b = Math.sin(t) * across;
    pts.push([x + ox + ux * a - uy * b, y + oy + uy * a + ux * b]);
  }
  return close(ccw(pts));
}
