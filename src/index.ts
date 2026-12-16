// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
export { computeShadows, unionShadows, type CasterProperties, type PropertyReader, type ShadowOptions, type ShadowResult } from './shadows.js';
export { shadeAlong, type LineInput, type ShadeAlong, type ShadowInput } from './shade-along.js';
export { ccw, crownShadow, ringArea, shadowPieces, shadowStep, type SunPosition } from './shadow-geometry.js';
export { sunAt, sunAtLocalTime } from './sun.js';
export { SunShadowsLayer, type SunShadowsLayerOptions, type SunShadowsListener } from './layer.js';
export { distanceMeters, EARTH_RADIUS_M, localFrame, type LocalFrame, type LngLat, type XY } from './geo.js';
export {
  angleBetween, discCorners, domePoint, skyDirection, SUN_DIAMETER, sunArcs, sunDiscAt, sunDiscs,
  type ArcDisc, type SunArcOptions, type SunDiscAt,
} from './sky.js';
