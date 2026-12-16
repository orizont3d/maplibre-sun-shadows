// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// Local meters around a point and back, for the short distances of a shadow or a street. An equirectangular frame
// on the sphere MapLibre uses (x east, y north): within a few kilometers its error is far below a meter.

/** The Earth radius MapLibre uses, in meters. */
export const EARTH_RADIUS_M = 6371008.8;
const RAD = Math.PI / 180;

/** A [longitude, latitude] pair, degrees. */
export type LngLat = [number, number];
/** A point in a local frame: [x east, y north], meters. */
export type XY = [number, number];

/** An equirectangular frame of local meters around a point, as `localFrame` makes it. */
export interface LocalFrame {
  /** The frame's origin, [lng, lat]. */
  center: LngLat;
  /** [lng, lat] (a third value is ignored) to local [x, y] meters. */
  toLocal(p: readonly number[]): XY;
  /** Local [x, y] meters back to [lng, lat]. */
  toLngLat(p: XY): LngLat;
}

/** A frame of local meters around `center`. */
export function localFrame(center: readonly number[]): LocalFrame {
  const c: LngLat = [center[0], center[1]];
  const ky = EARTH_RADIUS_M * RAD, kx = ky * Math.cos(c[1] * RAD);
  return {
    center: c,
    toLocal: (p) => [(p[0] - c[0]) * kx, (p[1] - c[1]) * ky],
    toLngLat: ([x, y]) => [c[0] + x / kx, c[1] + y / ky],
  };
}

/** The great-circle distance between two lng/lat points, in meters (haversine). */
export function distanceMeters(a: readonly number[], b: readonly number[]): number {
  const p1 = a[1] * RAD, p2 = b[1] * RAD, dp = p2 - p1, dl = (b[0] - a[0]) * RAD;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}
