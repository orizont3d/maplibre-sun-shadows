// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The shadows on a MapLibre map: a GeoJSON source with their union and one fill layer under the buildings, so overlaps
// darken once. Recomputed when the date, the Sun or the data change; nothing runs per frame.
import type { FeatureCollection, MultiPolygon } from 'geojson';
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { computeShadows, type ShadowOptions, type ShadowResult } from './shadows.js';
import type { SunPosition } from './shadow-geometry.js';
import { sunAt } from './sun.js';

/** Options of the `SunShadowsLayer` constructor (and of `setOptions`). */
export interface SunShadowsLayerOptions extends ShadowOptions {
  /** The id of the GeoJSON source and of the fill layer. */
  id: string;
  /** The buildings: Polygon / MultiPolygon features with a height (see `buildingHeight`). */
  buildings?: FeatureCollection | null;
  /** The trees: Point features with a height and a crown radius (see `treeHeight` and `crownRadius`). */
  trees?: FeatureCollection | null;
  /** The moment of the shadows. Default: now. */
  date?: Date;
  /** Where the Sun is computed. Default: the middle of the buildings and trees, else the map's center. */
  location?: [number, number];
  /** A fixed Sun instead of `date` and `location`. */
  sun?: SunPosition;
  /** Fill color. Default '#141a2a'. */
  color?: string;
  /** Fill opacity. Default 0.38. */
  opacity?: number;
  /** Insert the fill layer before this layer (for example the fill-extrusion of the buildings), when the map has
   *  it, else on top. Applied by `addTo` and, on the map, by `setOptions`. */
  beforeId?: string;
  /** The fill layer's `minzoom`. Default: none. Applied by `addTo` and, on the map, by `setOptions`. */
  minZoom?: number;
}

/** A listener of `SunShadowsLayer.on('update')`: the new shadows (null with the Sun down or too low, or no Sun yet)
 *  and the Sun they were computed for (null while no location is known). */
export type SunShadowsListener = (e: { type: 'update'; result: ShadowResult | null; sun: SunPosition | null }) => void;

const EMPTY: FeatureCollection<MultiPolygon> = { type: 'FeatureCollection', features: [] };

/** The middle of the data's bounding box, or null without data. */
function middleOf(...fcs: (FeatureCollection | null | undefined)[]): [number, number] | null {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  const visit = (c: unknown): void => {
    if (!Array.isArray(c)) return;
    if (typeof c[0] === 'number' && typeof c[1] === 'number') { w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]); return; }
    for (const x of c) visit(x);
  };
  for (const fc of fcs) for (const f of fc?.features ?? []) if (f.geometry && 'coordinates' in f.geometry) visit(f.geometry.coordinates);
  return Number.isFinite(w) ? [(w + e) / 2, (s + n) / 2] : null;
}

/** The shadows on a MapLibre map: a GeoJSON source with their union and one fill layer, both named `id`. Recomputed
 *  when the date, the Sun, the data or the options change; nothing runs per frame. */
export class SunShadowsLayer {
  /** The id of the GeoJSON source and of the fill layer. */
  readonly id: string;
  private options: SunShadowsLayerOptions;
  private map?: MLMap;
  private result: ShadowResult | null = null;
  private currentSun: SunPosition | null = null;
  private listeners = new Set<SunShadowsListener>();

  constructor(options: SunShadowsLayerOptions) {
    this.id = options.id;
    this.options = { ...options };
  }

  /** Adds the GeoJSON source and the fill layer to `map` (once its style is loaded) and computes the shadows. */
  addTo(map: MLMap): this {
    this.map = map;
    const o = this.options;
    if (!map.getSource(this.id)) map.addSource(this.id, { type: 'geojson', data: EMPTY });
    if (!map.getLayer(this.id)) {
      map.addLayer({
        id: this.id, type: 'fill', source: this.id, ...(o.minZoom !== undefined ? { minzoom: o.minZoom } : {}),
        paint: { 'fill-color': o.color ?? '#141a2a', 'fill-opacity': o.opacity ?? 0.38, 'fill-antialias': true },
      }, o.beforeId && map.getLayer(o.beforeId) ? o.beforeId : undefined);
    }
    this.update();
    return this;
  }

  /** Removes the layer and its source. */
  remove(): void {
    const m = this.map;
    if (!m) return;
    if (m.getLayer(this.id)) m.removeLayer(this.id);
    if (m.getSource(this.id)) m.removeSource(this.id);
    this.map = undefined;
  }

  /** Sets the moment of the shadows (a fixed `sun` is dropped) and recomputes them. */
  setDate(date: Date): this { this.options.date = date; this.options.sun = undefined; return this.update(); }
  /** Sets a fixed Sun (null: back to `date` and `location`) and recomputes the shadows. */
  setSun(sun: SunPosition | null): this { this.options.sun = sun ?? undefined; return this.update(); }
  /** Replaces the buildings, the trees or both (a key left out keeps its data) and recomputes the shadows. */
  setData(data: { buildings?: FeatureCollection | null; trees?: FeatureCollection | null }): this {
    if ('buildings' in data) this.options.buildings = data.buildings;
    if ('trees' in data) this.options.trees = data.trees;
    return this.update();
  }
  /** Changes options and recomputes the shadows; on the map, the fill's color, opacity, place (`beforeId`) and
   *  minimum zoom follow at once. */
  setOptions(options: Partial<Omit<SunShadowsLayerOptions, 'id'>>): this {
    this.options = { ...this.options, ...options };
    const m = this.map, o = this.options;
    if (m?.getLayer(this.id)) {
      m.setPaintProperty(this.id, 'fill-color', o.color ?? '#141a2a');
      m.setPaintProperty(this.id, 'fill-opacity', o.opacity ?? 0.38);
      if ('minZoom' in options) m.setLayerZoomRange(this.id, o.minZoom ?? 0, 24);
      if ('beforeId' in options) m.moveLayer(this.id, o.beforeId && m.getLayer(o.beforeId) ? o.beforeId : undefined);
    }
    return this.update();
  }

  /** The last computed shadows (null with the Sun down or too low). */
  getResult(): ShadowResult | null { return this.result; }
  /** The Sun the shadows were computed for (null before a map or a location is known). */
  getSun(): SunPosition | null { return this.currentSun; }

  /** Adds a listener called after every recompute. Returns the layer. */
  on(type: 'update', listener: SunShadowsListener): this { if (type === 'update') this.listeners.add(listener); return this; }
  /** Removes a listener added with `on`. Returns the layer. */
  off(type: 'update', listener: SunShadowsListener): this { if (type === 'update') this.listeners.delete(listener); return this; }

  /** Recomputes the shadows and updates the GeoJSON source. */
  update(): this {
    const o = this.options;
    const where = o.location ?? middleOf(o.buildings, o.trees) ?? (this.map ? (this.map.getCenter().toArray() as [number, number]) : null);
    this.currentSun = o.sun ?? (where ? sunAt(o.date ?? new Date(), where) : null);
    this.result = this.currentSun ? computeShadows({ buildings: o.buildings, trees: o.trees }, this.currentSun, o) : null;
    const src = this.map?.getSource(this.id) as GeoJSONSource | undefined;
    src?.setData(this.result?.union ? { type: 'FeatureCollection', features: [this.result.union] } : EMPTY);
    for (const l of this.listeners) l({ type: 'update', result: this.result, sun: this.currentSun });
    return this;
  }
}
