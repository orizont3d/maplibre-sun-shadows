// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The Sun in the sky over the map, as pure numbers for the Three.js layers in `./three`: the day's arc and the
// solstices' on a dome of `radius` meters around a place (x east, y north, z up), a disc at every full hour of the
// place's clock, an eclipse's phases as a string of small discs, the Sun at a given moment, and the corners of the
// Sun's disc as directions for a disc drawn at infinity. Positions from @orizont3d/astronomy.
import { eclipseAt, eclipseOfDay, placeTime, solsticeDays, sunPath, sunPosition, wallClock } from '@orizont3d/astronomy';

/** Options of `sunArcs` and `sunDiscs`. */
export interface SunArcOptions {
  /** The dome's radius, meters. Default 900. */
  radius?: number;
  /** Also the June and December solstices' arcs. Default true. */
  solstices?: boolean;
  /** Minutes between the phase discs of an eclipse. Default 10. */
  phaseStep?: number;
}

/** A disc on the Sun's dome, as `sunDiscs` gives it. */
export interface ArcDisc {
  /** The disc's center on the dome, local meters (x east, y north, z up). */
  at: [number, number, number];
  /** "07", "12": the local hour; '' for a phase disc or the Sun now. */
  label: string;
  /** The Moon over the disc, in Sun radii (x east, y up), or null without an eclipse. */
  moon: { dx: number; dy: number; r: number; obscured: number } | null;
  /** 'hour': a full hour of the place's clock; 'phase': a phase of an eclipse; 'now': the Sun at the given time. */
  kind: 'hour' | 'phase' | 'now';
}

type V3 = [number, number, number];
const R = Math.PI / 180;
const opts = (o: SunArcOptions = {}) => ({ radius: o.radius ?? 900, solstices: o.solstices ?? true, phaseStep: o.phaseStep ?? 10 });

/** A Sun direction (altitude, azimuth in degrees) to the local frame at `radius` meters. */
export function domePoint(altitude: number, azimuth: number, radius: number): V3 {
  const c = Math.cos(altitude * R);
  return [Math.sin(azimuth * R) * c * radius, Math.cos(azimuth * R) * c * radius, Math.sin(altitude * R) * radius];
}

// The astronomy dome vectors are x east, y up, z south.
const toLocal = (v: V3, radius: number): V3 => [v[0] * radius, -v[2] * radius, v[1] * radius];

/** The arcs of a local day ('YYYY-MM-DD'): the day's, then the solstices', as point lists above the horizon. */
export function sunArcs(day: string, lngLat: readonly number[], timeZone: string, options?: SunArcOptions): { day: V3[]; solstices: V3[][] } {
  const o = opts(options), [lng, lat] = lngLat;
  const noon = placeTime(`${day}T12:00`, timeZone);
  const arc = sunPath(noon, [lng, lat], 5).map((p) => toLocal(p.v, o.radius));
  const solstices = o.solstices ? solsticeDays(noon).map((d) => sunPath(d, [lng, lat], 5).map((p) => toLocal(p.v, o.radius))) : [];
  return { day: arc, solstices };
}

const moonOf = (t: Date, lngLat: readonly [number, number]): ArcDisc['moon'] => {
  const e = eclipseAt(t, lngLat);
  return e.obscured > 0 ? { dx: e.dx, dy: e.dy, r: e.moon, obscured: e.obscured } : null;
};

/** The discs at a local time ('YYYY-MM-DDTHH:MM'): every full hour with the Sun up, an eclipse's phases, the Sun now. */
export function sunDiscs(localTime: string, lngLat: readonly number[], timeZone: string, options?: SunArcOptions): ArcDisc[] {
  const o = opts(options), [lng, lat] = lngLat, day = localTime.slice(0, 10);
  const out: ArcDisc[] = [];
  for (let h = 0; h < 24; h++) {
    const hh = String(h).padStart(2, '0');
    const t = placeTime(`${day}T${hh}:00`, timeZone), p = sunPosition(t, [lng, lat]);
    if (p.altitude <= 0) continue;
    out.push({ at: domePoint(p.altitude, p.azimuth, o.radius), label: hh, moon: moonOf(t, [lng, lat]), kind: 'hour' });
  }
  const ecl = eclipseOfDay(placeTime(`${day}T12:00`, timeZone), [lng, lat]);
  if (ecl && wallClock(ecl.max, timeZone).date === day && o.phaseStep > 0) {
    for (let t = ecl.start.getTime(); t <= ecl.end.getTime(); t += o.phaseStep * 60000) {
      const d = new Date(t), p = sunPosition(d, [lng, lat]);
      out.push({ at: domePoint(p.altitude, p.azimuth, o.radius), label: '', moon: moonOf(d, [lng, lat]), kind: 'phase' });
    }
  }
  const now = placeTime(localTime, timeZone), p = sunPosition(now, [lng, lat]);
  if (p.altitude > 0) out.push({ at: domePoint(p.altitude, p.azimuth, o.radius), label: '', moon: moonOf(now, [lng, lat]), kind: 'now' });
  return out;
}

/** The Sun's mean apparent diameter, in degrees (31.9 arc minutes). */
export const SUN_DIAMETER = 0.53;

/** The Sun's disc at an instant, as `sunDiscAt` gives it. */
export interface SunDiscAt {
  /** Degrees from north, clockwise. */
  azimuth: number;
  /** The apparent altitude of the disc's center, degrees over a flat horizon. */
  altitude: number;
  /** The apparent altitude of the disc's top, degrees over a flat horizon. */
  top: number;
  /** The apparent altitude of the disc's bottom, degrees over a flat horizon. */
  bottom: number;
  /** False once the disc's top is under the horizon: nothing is drawn. */
  visible: boolean;
}

/** The Sun's disc at an instant, seen from `lngLat` (apparent altitude, refraction included by the Sun's position). */
export function sunDiscAt(instant: Date, lngLat: readonly number[]): SunDiscAt {
  const p = sunPosition(instant, [lngLat[0], lngLat[1]]), r = SUN_DIAMETER / 2;
  return { azimuth: p.azimuth, altitude: p.altitude, top: p.altitude + r, bottom: p.altitude - r, visible: p.altitude + r > 0 };
}

/** A direction in the sky as a unit vector in the local frame (x east, y north, z up). */
export function skyDirection(azimuth: number, altitude: number): V3 {
  const c = Math.cos(altitude * R);
  return [Math.sin(azimuth * R) * c, Math.cos(azimuth * R) * c, Math.sin(altitude * R)];
}

/** The four corners of the square round the disc, as directions (not unit): bottom left, bottom right, top right, top
 *  left, as seen facing the Sun. Each side spans the disc's `diameter` at the center; z < 0 is under the horizon. */
export function discCorners(azimuth: number, altitude: number, diameter = SUN_DIAMETER): [V3, V3, V3, V3] {
  const d = skyDirection(azimuth, altitude), k = Math.tan((diameter / 2) * R);
  const right: V3 = [Math.cos(azimuth * R), -Math.sin(azimuth * R), 0];
  const up: V3 = [-Math.sin(azimuth * R) * Math.sin(altitude * R), -Math.cos(azimuth * R) * Math.sin(altitude * R), Math.cos(altitude * R)];
  const at = (sx: number, sy: number): V3 => [d[0] + k * (sx * right[0] + sy * up[0]), d[1] + k * (sx * right[1] + sy * up[1]), d[2] + k * (sx * right[2] + sy * up[2])];
  return [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
}

/** The angle between two directions, in degrees. */
export function angleBetween(a: V3, b: V3): number {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], la = Math.hypot(...a), lb = Math.hypot(...b);
  return Math.acos(Math.max(-1, Math.min(1, dot / (la * lb)))) / R;
}
