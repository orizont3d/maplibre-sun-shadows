# @orizont3d/maplibre-sun-shadows

The shadows of buildings and trees on a MapLibre map at any date and time, as GeoJSON polygons you can draw and measure, plus the Sun's path and disc in the sky.

**Live demo:** https://orizont3d.github.io/maplibre-sun-shadows/

Works with MapLibre GL JS. Not affiliated with or endorsed by the MapLibre project.
Part of the Orizont family, the open engine behind MapTheClouds Map Stories, by MapTheClouds.
Extracted from the Orizont engine (https://github.com/orizont3d/orizont).

## Install

```sh
npm install @orizont3d/maplibre-sun-shadows maplibre-gl
```

`maplibre-gl` (5 or 6) is a peer dependency; `three` (0.170 or later) too, only for the `./three` entry.

## Example

```js
import { Map } from 'maplibre-gl';
import { SunShadowsLayer, shadeAlong } from '@orizont3d/maplibre-sun-shadows';

const map = new Map({ container: 'map', style: 'https://demotiles.maplibre.org/style.json', center: [23.59, 46.77], zoom: 16, pitch: 50 });
const shadows = new SunShadowsLayer({ id: 'shadows', buildings, trees, date: new Date('2026-06-21T12:00:00Z'), beforeId: 'buildings-3d' });

map.on('load', () => {
  shadows.addTo(map);
  const s = shadeAlong(street, shadows.getResult());   // { length, shaded, fraction } in meters, or null at night
  if (s?.fraction != null) console.log(`${Math.round(s.fraction * 100)} % of the street in shade`); // fraction is null for an empty line
});
```

`buildings` is a GeoJSON FeatureCollection of polygons with a `height` (and optional `min_height`) in meters, like a fill-extrusion source; `trees` of points with `height` and `crown_radius`; `street` a LineString.

## API

### `computeShadows({ buildings, trees }, sun, options?)`

Pure: no map, no DOM. `sun` is `{ azimuth, altitude }` in degrees (azimuth clockwise from north). Returns `{ sun, casters, union, skipped }` or **null when the Sun is at or under `minAltitude`** (no shadows, never infinite ones).

- `casters`: a FeatureCollection, one feature per caster with `{ kind: 'building' | 'tree', id, height }`.
- `union`: all the shadows as one MultiPolygon feature (overlaps counted once), or null when nothing casts.
- `skipped`: features with no known height (or crown) or no usable geometry. They cast nothing.

| Option | Default | |
| --- | --- | --- |
| `buildingHeight` | `height`, else `render_height` | A property name or a function of the properties. Unknown = no shadow. |
| `buildingBase` | `min_height`, else `render_min_height`, else 0 | A raised block casts a shadow detached from its foot. |
| `treeHeight` | `height` | To the top of the crown. |
| `crownRadius` | `crown_radius`, else half of `crown_diameter` | |
| `minAltitude` | 2 | Degrees. At or under it: null. |
| `maxLength` | none | Caps a shadow's reach in meters (for drawing at a very low Sun). |
| `crownSegments` | 16 | Points on a crown's ellipse. |

A building's shadow is its footprint (holes included, so a courtyard gets its light) swept from its base to its top along the ray, `height / tan(altitude)` meters away from the Sun. A tree's crown is a sphere whose shadow is an ellipse along the ray.

### `shadeAlong(line, shadows)`

The part of a line in shadow: `{ length, shaded, fraction }` (meters, and their ratio 0..1). `line` is a LineString, a MultiLineString, a Feature of one, or a coordinate array; `shadows` a `computeShadows` result or any (Multi)Polygon GeoJSON. Overlapping shadows count once. Null when `shadows` is null (the Sun down: no direct sun is not the same as shade); `fraction` is null for a line of no length.

### `new SunShadowsLayer(options)`

The shadows on a map: one GeoJSON source and one `fill` layer with the union, so overlaps darken once. Options: `id` (required), `buildings`, `trees`, `date` (default now), `location` (where the Sun is computed; default the middle of the data, else the map's center), `sun` (a fixed Sun instead), `color` (`'#141a2a'`), `opacity` (0.38), `beforeId`, `minZoom`, and every `computeShadows` option.

- `addTo(map)`, `remove()`
- `setDate(date)`, `setSun(sun | null)`, `setData({ buildings?, trees? })`, `setOptions(partial)`: each recomputes once (nothing runs per frame).
- `getResult()`: the last `computeShadows` result; `getSun()`: the Sun it used.
- `on('update', listener)`, `off('update', listener)`: `{ type, result, sun }` after each recompute.

### The Sun

- `sunAt(date, [lng, lat])`, `sunAtLocalTime('2026-06-21T14:00', 'Europe/Bucharest', [lng, lat])`: `{ azimuth, altitude }` from `@orizont3d/astronomy`.
- `sunArcs`, `sunDiscs`, `sunDiscAt`, `discCorners`, `domePoint`, `skyDirection`: the numbers behind the sky layers, pure.

### `@orizont3d/maplibre-sun-shadows/three`

Two MapLibre custom layers drawn with Three.js in the map's own WebGL context (via `@orizont3d/maplibre-three-models`):

- `new SunArcLayer({ id?, center, timeZone, radius?, solstices?, phaseStep?, colors? })`, then `setTime('YYYY-MM-DDTHH:MM')`: the day's path on a dome of `radius` meters (default 900) round `center`, the solstices' arcs, a numbered disc at each full hour of the local clock, an eclipse's phases, and the Sun at that moment.
- `new SunDiscLayer({ id?, color? })`, then `setTime(date, [lng, lat])` or `setSun(sunDiscAt(...))`: the Sun's disc at its true apparent size, where it is seen from the camera, behind the buildings. Nothing at night.

## Accessibility

The shadows are drawn on the map canvas, which screen readers do not see. Give the numbers as text: the Sun's altitude and the share of a street in shade (`shadeAlong`) say what the picture shows. A time control should be a native range input with a visible label, `aria-valuetext` with the local time, and the result in an `aria-live` region; the demo does this. The layers do not animate by themselves; if you animate the time, offer a pause and respect `prefers-reduced-motion`.

## Limits

- Flat ground at each caster's foot: no terrain, no shadows on walls or roofs, no self-shadowing of a facade.
- Hard edges: no penumbra, no light through the leaves; a tree is a crown only (no trunk).
- A building's height is taken as given; one with no known height casts nothing.
- Local meters in an equirectangular frame round each caster and each line: well under a meter of error at street scale; split lines longer than a few kilometers.
- `SunShadowsLayer` takes GeoJSON. Buildings from vector tiles: read them with `map.querySourceFeatures` and pass them in (tile-clipped pieces merge in the union).
- Many thousands of buildings take time on the CPU (the union of every shadow); compute round the view, or once per hour of a day and reuse.
- The sky layers draw in Mercator only (hidden on the globe).

## Demo

`npm run demo` serves a map of a synthetic block (ten buildings, nine trees, one street) on MapLibre's demo tiles, with a day picker, a time slider, the share of the street in shade, the Sun's path and its disc. What to check: [BROWSER_TESTING.md](BROWSER_TESTING.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the setup, the checks a change must pass and the sign-off. Please follow the [code of conduct](CODE_OF_CONDUCT.md), and report security issues privately as in [SECURITY.md](SECURITY.md).

## License

MIT, see [LICENSE](LICENSE). Notes on outside sources: [THIRD_PARTY.md](THIRD_PARTY.md).
