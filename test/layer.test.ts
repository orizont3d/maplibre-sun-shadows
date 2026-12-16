// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { SunShadowsLayer } from '../src/layer.js';
import { building, fc } from './helpers.js';

/** A fake map: sources and layers in plain objects, no WebGL. */
function fakeMap() {
  const sources = new Map<string, { data: unknown; setData(d: unknown): void }>();
  const layers = new Map<string, { spec: Record<string, unknown>; before?: string }>();
  const paint: Record<string, unknown> = {};
  const map = {
    getSource: (id: string) => sources.get(id),
    addSource: (id: string, spec: { data: unknown }) => { const s = { data: spec.data, setData(d: unknown) { s.data = d; } }; sources.set(id, s); },
    removeSource: (id: string) => sources.delete(id),
    getLayer: (id: string) => layers.get(id),
    addLayer: (spec: Record<string, unknown>, before?: string) => layers.set(spec.id as string, { spec, before }),
    removeLayer: (id: string) => layers.delete(id),
    setPaintProperty: (_id: string, k: string, v: unknown) => { paint[k] = v; },
    setLayerZoomRange: (id: string, min: number, max: number) => { const l = layers.get(id)!; l.spec = { ...l.spec, minzoom: min, maxzoom: max }; },
    moveLayer: (id: string, before?: string) => { const l = layers.get(id)!; layers.delete(id); layers.set(id, { ...l, before }); },
    getCenter: () => ({ toArray: () => [10, 45] }),
  };
  return { map: map as unknown as MLMap, sources, layers, paint };
}

describe('SunShadowsLayer', () => {
  const blocks = fc([building(0, 0, 10, { height: 10 })]);

  it('adds a GeoJSON source and one fill layer before the given layer, with the union', () => {
    const f = fakeMap();
    f.layers.set('buildings-3d', { spec: { id: 'buildings-3d' } });
    const layer = new SunShadowsLayer({ id: 'shadows', buildings: blocks, sun: { azimuth: 180, altitude: 45 }, beforeId: 'buildings-3d' }).addTo(f.map);
    expect(f.layers.get('shadows')?.before).toBe('buildings-3d');
    expect(f.layers.get('shadows')?.spec.type).toBe('fill');
    const data = f.sources.get('shadows')?.data as { features: unknown[] };
    expect(data.features).toHaveLength(1);
    expect(layer.getResult()?.casters.features).toHaveLength(1);
  });

  it('empties the source with the Sun down, and tells its listeners', () => {
    const f = fakeMap(), seen: (number | null)[] = [];
    const layer = new SunShadowsLayer({ id: 's', buildings: blocks, sun: { azimuth: 180, altitude: 45 } }).addTo(f.map);
    layer.on('update', (e) => seen.push(e.result ? e.result.casters.features.length : null));
    layer.setSun({ azimuth: 180, altitude: -3 });
    expect((f.sources.get('s')?.data as { features: unknown[] }).features).toHaveLength(0);
    expect(layer.getResult()).toBeNull();
    layer.setDate(new Date('2026-06-21T10:00:00Z'));   // midday at 10 E: the Sun from the date and the data's place
    expect(layer.getSun()!.altitude).toBeGreaterThan(50);
    expect(seen).toEqual([null, 1]);
  });

  it('setOptions on the map moves the fill and changes its minimum zoom at once, not only at the next addTo', () => {
    const f = fakeMap();
    f.layers.set('labels', { spec: { id: 'labels' } });
    const layer = new SunShadowsLayer({ id: 's', buildings: blocks, sun: { azimuth: 180, altitude: 45 } }).addTo(f.map);
    expect(f.layers.get('s')?.before).toBeUndefined();
    layer.setOptions({ minZoom: 14, beforeId: 'labels' });
    expect(f.layers.get('s')?.spec.minzoom).toBe(14);
    expect(f.layers.get('s')?.before).toBe('labels');
    layer.setOptions({ beforeId: 'not-on-the-map' });   // like addTo: a layer that is not there puts it on top
    expect(f.layers.get('s')?.before).toBeUndefined();
    layer.setOptions({ minZoom: undefined });
    expect(f.layers.get('s')?.spec.minzoom).toBe(0);
  });

  it('updates its data and paint, and removes itself', () => {
    const f = fakeMap();
    const layer = new SunShadowsLayer({ id: 's', sun: { azimuth: 180, altitude: 45 } }).addTo(f.map);
    expect(layer.getResult()?.union).toBeNull();
    layer.setData({ buildings: blocks });
    expect((f.sources.get('s')?.data as { features: unknown[] }).features).toHaveLength(1);
    layer.setOptions({ opacity: 0.5 });
    expect(f.paint['fill-opacity']).toBe(0.5);
    layer.remove();
    expect(f.layers.has('s')).toBe(false);
    expect(f.sources.has('s')).toBe(false);
  });
});
