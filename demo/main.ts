// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Feature, FeatureCollection, LineString } from 'geojson';
import { placeTime } from '@orizont3d/astronomy';
import { localFrame, shadeAlong, SunShadowsLayer } from '../src/index.js';
import { SunArcLayer, SunDiscLayer } from '../src/three/index.js';

const CENTER: [number, number] = [23.59, 46.77];
const TZ = 'Europe/Bucharest';
const f = localFrame(CENTER);

// A synthetic block: two rows of buildings either side of an east-west street, a row of trees along it.
const box = (x: number, y: number, w: number, d: number, height: number): Feature => ({
  type: 'Feature', properties: { height },
  geometry: { type: 'Polygon', coordinates: [[[x, y], [x + w, y], [x + w, y + d], [x, y + d], [x, y]].map((p) => f.toLngLat(p as [number, number]))] },
});
const buildings: FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    box(-120, 12, 40, 30, 24), box(-70, 12, 30, 25, 12), box(-30, 12, 50, 35, 36), box(30, 12, 35, 20, 9), box(75, 12, 45, 30, 18),
    box(-120, -45, 35, 33, 15), box(-75, -40, 45, 28, 27), box(-20, -50, 30, 38, 6), box(20, -42, 40, 30, 21), box(70, -38, 50, 26, 30),
  ],
};
const trees: FeatureCollection = {
  type: 'FeatureCollection',
  features: Array.from({ length: 9 }, (_, i) => ({ type: 'Feature', properties: { height: 9 + (i % 3) * 2, crown_radius: 3 + (i % 2) }, geometry: { type: 'Point', coordinates: f.toLngLat([-110 + i * 27, -8]) } })),
};
const street: Feature<LineString> = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [f.toLngLat([-130, 0]), f.toLngLat([130, 0])] } };

const map = new maplibregl.Map({ container: 'map', style: 'https://demotiles.maplibre.org/style.json', center: CENTER, zoom: 16.6, pitch: 55, bearing: -20, maxPitch: 75 });
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }));

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const day = $<HTMLInputElement>('day'), time = $<HTMLInputElement>('time'), clock = $<HTMLOutputElement>('clock');
const sunText = $('sun'), streetText = $('street'), arcBox = $<HTMLInputElement>('arc'), discBox = $<HTMLInputElement>('disc');

const shadows = new SunShadowsLayer({ id: 'sun-shadows', buildings, trees, location: CENTER, beforeId: 'buildings', maxLength: 600 });
const arc = new SunArcLayer({ id: 'sun-arc', center: CENTER, timeZone: TZ, radius: 220 });
const disc = new SunDiscLayer({ id: 'sun-disc' });

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

function update() {
  const local = `${day.value || '2026-06-21'}T${hhmm(Number(time.value))}`;
  const instant = placeTime(local, TZ);
  clock.value = hhmm(Number(time.value));
  shadows.setDate(instant);
  const sun = shadows.getSun()!, res = shadows.getResult();
  const sunLine = sun.altitude > 0 ? `Sun at ${sun.altitude.toFixed(1)} degrees, azimuth ${sun.azimuth.toFixed(0)} degrees.` : 'The Sun is below the horizon.';
  sunText.textContent = res ? `${sunLine} ${res.casters.features.length} shadows.` : `${sunLine} No shadows (the Sun is under 2 degrees).`;
  time.setAttribute('aria-valuetext', `${clock.value} local time. ${sunLine}`);
  const s = shadeAlong(street, res);
  streetText.textContent = s && s.fraction !== null
    ? `${Math.round(s.fraction * 100)} % in shade (${Math.round(s.shaded)} of ${Math.round(s.length)} m).`
    : 'No direct sun: shade not measured.';
  if (map.getLayer('sun-arc')) arc.setTime(local);
  if (map.getLayer('sun-disc')) disc.setTime(instant, CENTER);
}

map.on('load', () => {
  map.addSource('buildings', { type: 'geojson', data: buildings });
  map.addSource('trees', { type: 'geojson', data: trees });
  map.addSource('street', { type: 'geojson', data: street });
  map.addLayer({ id: 'street', type: 'line', source: 'street', paint: { 'line-color': '#9a8f7c', 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 4, 18, 30] } });
  map.addLayer({ id: 'buildings', type: 'fill-extrusion', source: 'buildings', paint: { 'fill-extrusion-color': '#d8d2c6', 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': 0.95 } });
  map.addLayer({ id: 'trees', type: 'circle', source: 'trees', paint: { 'circle-color': '#3f6a3a', 'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 15, 2, 18, 16], 'circle-pitch-alignment': 'map' } });
  shadows.addTo(map);
  map.addLayer(arc);
  map.addLayer(disc);
  update();
});

time.addEventListener('input', update);
// Page Up / Page Down: one hour (the browsers' own step there is a share of the range).
time.addEventListener('keydown', (e) => {
  if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
  e.preventDefault();
  const v = Number(time.value) + (e.key === 'PageUp' ? 60 : -60);
  time.value = String(Math.max(Number(time.min), Math.min(Number(time.max), v)));
  update();
});
day.addEventListener('change', update);
arcBox.addEventListener('change', () => map.setLayoutProperty('sun-arc', 'visibility', arcBox.checked ? 'visible' : 'none'));
discBox.addEventListener('change', () => map.setLayoutProperty('sun-disc', 'visibility', discBox.checked ? 'visible' : 'none'));
