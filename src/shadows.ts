// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The shadows of buildings and trees as GeoJSON: one polygon per caster and their union, computed on the CPU from the
// Sun's position. Pure (no map, no DOM), so the same result can be drawn, measured or tested.
import type { Feature, FeatureCollection, Geometry, GeoJsonProperties, MultiPolygon, Polygon, Position } from 'geojson';
import polygonClipping from 'polygon-clipping';
import { localFrame, type XY } from './geo.js';
import { crownShadow, shadowPieces, shadowStep, type SunPosition } from './shadow-geometry.js';

/** A number read from a feature's properties; null when it is missing or not a finite number. */
export type PropertyReader = string | ((properties: GeoJsonProperties) => number | null | undefined);

/** Options of `computeShadows`: where the heights and crowns are read, and when and how far shadows are cast. */
export interface ShadowOptions {
  /** Building height in meters. Default: `height`, else `render_height` (as in a fill-extrusion). Unknown = no shadow. */
  buildingHeight?: PropertyReader;
  /** Height of the building's base in meters. Default: `min_height`, else `render_min_height`, else 0. */
  buildingBase?: PropertyReader;
  /** Tree height (to the top of the crown) in meters. Default: `height`. Unknown = no shadow. */
  treeHeight?: PropertyReader;
  /** Crown radius in meters. Default: `crown_radius`, else half of `crown_diameter`. Unknown = no shadow. */
  crownRadius?: PropertyReader;
  /** At or under this solar altitude (degrees) there are no shadows and the result is null. Default 2. */
  minAltitude?: number;
  /** Cap on a shadow's reach in meters (for drawing at a very low Sun). Default: no cap. */
  maxLength?: number;
  /** Points on a crown's ellipse. Default 16. */
  crownSegments?: number;
}

/** The properties of a caster's shadow feature. */
export interface CasterProperties {
  /** 'building' or 'tree'. */
  kind: 'building' | 'tree';
  /** The caster's feature id, or its index in its list when it has none. */
  id: string | number;
  /** The caster's height in meters, as read from its properties. */
  height: number
}

/** What `computeShadows` returns. */
export interface ShadowResult {
  /** The Sun the shadows were cast by (a copy). */
  sun: SunPosition;
  /** One feature per caster that casts, its shadow as the union of its pieces. */
  casters: FeatureCollection<Polygon | MultiPolygon, CasterProperties>;
  /** All the shadows as one MultiPolygon (overlaps counted once); null when nothing casts. */
  union: Feature<MultiPolygon, { count: number }> | null;
  /** Features skipped because their height (or crown) is unknown or their geometry is not usable. */
  skipped: number;
}

type MultiPoly = XY[][][];

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

function reader(r: PropertyReader | undefined, fallback: (p: Record<string, unknown>) => number | null): (p: GeoJsonProperties) => number | null {
  if (typeof r === 'function') return (p) => num(r(p));
  if (typeof r === 'string') return (p) => num(p?.[r]);
  return (p) => fallback(p ?? {});
}

const heightOf = (o: ShadowOptions) => reader(o.buildingHeight, (p) => num(p.height) ?? num(p.render_height));
const baseOf = (o: ShadowOptions) => reader(o.buildingBase, (p) => num(p.min_height) ?? num(p.render_min_height) ?? 0);
const treeHeightOf = (o: ShadowOptions) => reader(o.treeHeight, (p) => num(p.height));
const crownOf = (o: ShadowOptions) => reader(o.crownRadius, (p) => num(p.crown_radius) ?? ((d) => (d === null ? null : d / 2))(num(p.crown_diameter)));

const polygonsOf = (g: Geometry | null | undefined): Position[][][] => (g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []);
const pointsOf = (g: Geometry | null | undefined): Position[] => (g?.type === 'Point' ? [g.coordinates] : g?.type === 'MultiPoint' ? g.coordinates : []);

function toGeometry(mp: MultiPoly): Polygon | MultiPolygon {
  return mp.length === 1 ? { type: 'Polygon', coordinates: mp[0] } : { type: 'MultiPolygon', coordinates: mp };
}

/**
 * The shadows of `buildings` (Polygon / MultiPolygon features with a height) and `trees` (Point features with a
 * height and a crown radius) for the Sun at `sun`, on flat ground. Null when the Sun is at or under `minAltitude`:
 * no shadows, never infinite ones.
 */
export function computeShadows(
  input: { buildings?: FeatureCollection | Feature[] | null; trees?: FeatureCollection | Feature[] | null },
  sun: SunPosition,
  options: ShadowOptions = {},
): ShadowResult | null {
  const step = shadowStep(sun, options.minAltitude ?? 2);
  if (!step) return null;
  const maxLength = options.maxLength ?? Infinity, segments = options.crownSegments ?? 16;
  const list = (fc: FeatureCollection | Feature[] | null | undefined): Feature[] => (!fc ? [] : Array.isArray(fc) ? fc : fc.features);
  const casters: Feature<Polygon | MultiPolygon, CasterProperties>[] = [];
  let skipped = 0;

  const h = heightOf(options), b = baseOf(options);
  list(input.buildings).forEach((f, i) => {
    const height = h(f.properties), base = b(f.properties) ?? 0;
    const polys = polygonsOf(f.geometry).filter((p) => p[0] && p[0].length >= 4);
    if (height === null || !(height > base) || !polys.length) { skipped++; return; }
    const frame = localFrame(polys[0][0][0]);
    const pieces: MultiPoly = [];
    for (const p of polys) pieces.push(...shadowPieces(p.map((r) => r.map(frame.toLocal)), height, base, step, maxLength));
    if (!pieces.length) { skipped++; return; }
    const merged = polygonClipping.union(pieces[0], ...pieces.slice(1)) as MultiPoly;
    if (!merged.length) { skipped++; return; }
    const ll = merged.map((poly) => poly.map((ring) => ring.map(frame.toLngLat)));
    casters.push({ type: 'Feature', properties: { kind: 'building', id: f.id ?? i, height }, geometry: toGeometry(ll) });
  });

  const th = treeHeightOf(options), cr = crownOf(options);
  list(input.trees).forEach((f, i) => {
    const height = th(f.properties), radius = cr(f.properties), pts = pointsOf(f.geometry);
    if (height === null || radius === null || !(height > 0) || !(radius > 0) || !pts.length) { skipped++; return; }
    const shapes: MultiPoly = [];
    for (const p of pts) {
      const frame = localFrame(p);
      const ring = crownShadow(0, 0, height, radius, step, maxLength, segments);
      if (ring.length) shapes.push([ring.map(frame.toLngLat)]);
    }
    if (!shapes.length) { skipped++; return; }
    const merged = shapes.length === 1 ? shapes : (polygonClipping.union(shapes[0], ...shapes.slice(1)) as MultiPoly);
    casters.push({ type: 'Feature', properties: { kind: 'tree', id: f.id ?? i, height }, geometry: toGeometry(merged) });
  });

  return { sun: { ...sun }, casters: { type: 'FeatureCollection', features: casters }, union: unionShadows(casters), skipped };
}

/** The union of shadow polygons as one MultiPolygon feature (overlaps counted once); null when there are none. */
export function unionShadows(features: readonly Feature<Polygon | MultiPolygon, unknown>[] | FeatureCollection<Polygon | MultiPolygon, unknown>): Feature<MultiPolygon, { count: number }> | null {
  const fs = Array.isArray(features) ? features : (features as FeatureCollection<Polygon | MultiPolygon, unknown>).features;
  const geoms = fs.map((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as MultiPoly).filter((g) => g.length);
  if (!geoms.length) return null;
  const merged = polygonClipping.union(geoms[0], ...geoms.slice(1)) as MultiPoly;
  if (!merged.length) return null;
  return { type: 'Feature', properties: { count: fs.length }, geometry: { type: 'MultiPolygon', coordinates: merged } };
}
