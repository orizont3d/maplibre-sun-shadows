// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The Sun's position for the shadows, from @orizont3d/astronomy (no astronomy here).
import { placeTime, sunPosition } from '@orizont3d/astronomy';
import type { SunPosition } from './shadow-geometry.js';

/** The Sun over `lngLat` at an instant: azimuth clockwise from north, apparent altitude, both in degrees. */
export function sunAt(instant: Date, lngLat: readonly number[]): SunPosition {
  const p = sunPosition(instant, [lngLat[0], lngLat[1]]);
  return { azimuth: p.azimuth, altitude: p.altitude };
}

/** The Sun over `lngLat` at a local wall-clock time ('YYYY-MM-DDTHH:MM') in an IANA time zone. */
export function sunAtLocalTime(localTime: string, timeZone: string, lngLat: readonly number[]): SunPosition {
  return sunAt(placeTime(localTime, timeZone), lngLat);
}
