// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// How much of a line (a street, a path) lies in shadow: each segment is cut where it crosses a shadow's edge and every
// piece is tested by its middle, so overlapping shadows count once. Lengths in local meters around the line's start
// (fine for a street; split very long lines).
import type { Feature, FeatureCollection, Geometry, LineString, MultiLineString, MultiPolygon, Polygon, Position } from 'geojson';
import { localFrame, type XY } from './geo.js';
import type { ShadowResult } from './shadows.js';

/** How much of a line lies in shadow, as `shadeAlong` gives it. */
export interface ShadeAlong {
  /** The line's length, meters. */
  length: number;
  /** The length in shadow, meters. */
  shaded: number;
  /** shaded / length, 0..1; null for a line of no length. */
  fraction: number | null;
}

/** The line of `shadeAlong`: a GeoJSON LineString or MultiLineString, a Feature with one, or [lng, lat] positions. */
export type LineInput = LineString | MultiLineString | Feature<LineString | MultiLineString> | Position[];
/** The shadows of `shadeAlong`: a `computeShadows` result (its union), any (Multi)Polygon GeoJSON, or null / undefined
 *  for no result (the Sun down or too low; `shadeAlong` then returns null). */
export type ShadowInput = ShadowResult | Feature<Polygon | MultiPolygon> | FeatureCollection<Polygon | MultiPolygon> | Polygon | MultiPolygon | null | undefined;

function linesOf(l: LineInput): Position[][] {
  if (Array.isArray(l)) return [l];
  const g = l.type === 'Feature' ? l.geometry : l;
  return g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
}

function polygonsOf(s: Exclude<ShadowInput, null | undefined>): Position[][][] {
  if ('casters' in s) return s.union ? s.union.geometry.coordinates : [];
  const geoms: Geometry[] = s.type === 'FeatureCollection' ? s.features.map((f) => f.geometry) : s.type === 'Feature' ? [s.geometry] : [s];
  const out: Position[][][] = [];
  for (const g of geoms) {
    if (g?.type === 'Polygon') out.push(g.coordinates);
    else if (g?.type === 'MultiPolygon') out.push(...g.coordinates);
  }
  return out;
}

function inRing(x: number, y: number, ring: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Where segment a-b crosses segment c-d, as the share along a-b (0..1); null when they do not cross. */
function crossing(a: XY, b: XY, c: XY, d: XY): number | null {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qx = c[0] - a[0], qy = c[1] - a[1];
  const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
  return t > 0 && t < 1 && u >= 0 && u <= 1 ? t : null;
}

/**
 * The length of `line` in shadow. `shadows` is a `computeShadows` result or any (Multi)Polygon GeoJSON. Null when
 * `shadows` is null (the Sun is down or too low: no shadow is not the same as full shade).
 */
export function shadeAlong(line: LineInput, shadows: ShadowInput): ShadeAlong | null {
  if (!shadows) return null;
  const lines = linesOf(line).filter((l) => l.length >= 2);
  if (!lines.length) return { length: 0, shaded: 0, fraction: null };
  const frame = localFrame(lines[0][0]);
  const polys = polygonsOf(shadows).map((p) => p.map((r) => r.map(frame.toLocal)));
  const boxes = polys.map((p) => {
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const [x, y] of p[0] ?? []) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
    return [w, s, e, n];
  });
  const inside = (x: number, y: number) => polys.some((p, i) => {
    const [w, s, e, n] = boxes[i];
    return x >= w && x <= e && y >= s && y <= n && inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h));
  });
  let length = 0, shaded = 0;
  for (const l of lines) {
    const pts = l.map(frame.toLocal);
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!(len > 0)) continue;
      length += len;
      const ts = [0, 1];
      const sw = Math.min(a[0], b[0]), se = Math.max(a[0], b[0]), ss = Math.min(a[1], b[1]), sn = Math.max(a[1], b[1]);
      polys.forEach((p, i) => {
        const [w, s, e, n] = boxes[i];
        if (e < sw || w > se || n < ss || s > sn) return;
        for (const ring of p) for (let j = 0; j + 1 < ring.length; j++) { const t = crossing(a, b, ring[j], ring[j + 1]); if (t !== null) ts.push(t); }
      });
      ts.sort((x, y) => x - y);
      for (let j = 0; j + 1 < ts.length; j++) {
        const t0 = ts[j], t1 = ts[j + 1];
        if (t1 - t0 < 1e-12) continue;
        const tm = (t0 + t1) / 2;
        if (inside(a[0] + (b[0] - a[0]) * tm, a[1] + (b[1] - a[1]) * tm)) shaded += (t1 - t0) * len;
      }
    }
  }
  return { length, shaded, fraction: length > 0 ? shaded / length : null };
}
