// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';
import { localFrame } from '../src/geo.js';

/** A synthetic place: a field at 45 N, nothing real. */
export const ORIGIN: [number, number] = [10, 45];
export const frame = localFrame(ORIGIN);

/** A square of `side` meters with its south-west corner `x`, `y` meters east / north of ORIGIN, as a lng/lat ring. */
export function square(x: number, y: number, side: number): Position[] {
  return [[x, y], [x + side, y], [x + side, y + side], [x, y + side], [x, y]].map((p) => frame.toLngLat(p as [number, number]));
}

export function building(x: number, y: number, side: number, props: Record<string, unknown>, id?: string): Feature<Polygon> {
  return { type: 'Feature', id, properties: props, geometry: { type: 'Polygon', coordinates: [square(x, y, side)] } };
}

export function tree(x: number, y: number, props: Record<string, unknown>): Feature {
  return { type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: frame.toLngLat([x, y]) } };
}

export const fc = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });

const ringArea = (r: Position[]) => {
  const p = r.map(frame.toLocal);
  let a = 0;
  for (let i = 0; i + 1 < p.length; i++) a += p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1];
  return Math.abs(a / 2);
};

/** Area in square meters (outer rings minus holes). */
export function areaOf(g: Polygon | MultiPolygon): number {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.reduce((s, p) => s + ringArea(p[0]) - p.slice(1).reduce((h, r) => h + ringArea(r), 0), 0);
}

/** The local-meter extent of a geometry: [west, south, east, north] from ORIGIN. */
export function extentOf(g: Polygon | MultiPolygon): [number, number, number, number] {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of polys) for (const [x, y] of p[0].map(frame.toLocal)) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  return [w, s, e, n];
}

/** Is local point (x, y) inside the geometry (outer ring, not in a hole)? */
export function contains(g: Polygon | MultiPolygon, x: number, y: number): boolean {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const inRing = (ring: Position[]) => {
    const r = ring.map(frame.toLocal);
    let inside = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  return polys.some((p) => inRing(p[0]) && !p.slice(1).some(inRing));
}
