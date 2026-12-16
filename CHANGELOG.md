# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-25

First public release.

### Added

- `computeShadows`: the shadows of buildings (polygons with a height and an optional base, as in a fill-extrusion) and trees (points with a height and a crown radius) for a Sun position, as GeoJSON: one polygon per caster and their union. Null with the Sun at or under `minAltitude`.
- `shadeAlong`: the length and share of a line (a street, a path) in shadow.
- `SunShadowsLayer`: the shadows on a MapLibre map as one fill layer, recomputed when the date, the Sun or the data change.
- `sunAt`, `sunAtLocalTime`: the Sun's position from `@orizont3d/astronomy`.
- `@orizont3d/maplibre-sun-shadows/three`: `SunArcLayer` (the day's path of the Sun on a dome, hour discs, solstice arcs, eclipse phases) and `SunDiscLayer` (the Sun's disc at its true apparent size behind the buildings).

[0.1.0]: https://github.com/orizont3d/maplibre-sun-shadows/releases/tag/v0.1.0
