// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The Sun's disc as seen from the camera: one square whose corners are DIRECTIONS in the sky, projected as points at
// infinity (w = 0) through MapLibre's matrix, so the disc stands where the computed Sun would be seen and keeps its
// true apparent size. Drawn at the far end of the depth range and depth-tested, so the buildings drawn before it cover
// it. The part under the flat horizon is not drawn. One plain color with an antialiased rim; no glow.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { disposeScene, drawLayer, mapRenderer, releaseMapRenderer } from '@orizont3d/maplibre-three-models';
import { discCorners, sunDiscAt, type SunDiscAt } from '../sky.js';

const VERT = /* glsl */ `
varying vec2 vAt;
varying float vUp;
void main() {
  vAt = uv * 2.0 - 1.0;
  vUp = position.z;
  // A direction, not a point: w = 0 puts it at infinity along the view. z just inside the far plane, behind every building.
  vec4 c = projectionMatrix * vec4(position, 0.0);
  gl_Position = vec4(c.xy, c.w * 0.99995, c.w);
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
varying vec2 vAt;
varying float vUp;
void main() {
  if (vUp < 0.0) discard;                       // under the flat horizon
  float r = length(vAt), w = fwidth(r) * 1.5;
  float a = 1.0 - smoothstep(1.0 - w, 1.0, r);  // the rim, one pixel and a half soft
  if (a <= 0.0) discard;
  gl_FragColor = vec4(uColor, a);
}`;

/** "#rrggbb" as the canvas shows it (sRGB values written as they are: the map's canvas takes them unconverted). */
const rgb = (hex: string) => { const n = parseInt(/^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : 'ffefc2', 16); return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

/** Options of the `SunDiscLayer` constructor. */
export interface SunDiscLayerOptions {
  /** The layer's id in the map's style. Default 'sun-disc'. */
  id?: string;
  /** The disc's color, '#rrggbb'. Default '#ffefc2'. */
  color?: string
}

/** The Sun's disc as seen from the camera, at its true apparent size: a MapLibre custom layer drawn with Three.js in
 *  the map's own WebGL context. Nothing is drawn until `setSun` or `setTime` gives a Sun above the horizon. */
export class SunDiscLayer implements CustomLayerInterface {
  /** The MapLibre `CustomLayerInterface` id: the `id` of the options, default 'sun-disc'. */
  readonly id: string;
  /** The MapLibre `CustomLayerInterface` type: always 'custom'. */
  readonly type = 'custom' as const;
  /** The MapLibre `CustomLayerInterface` rendering mode: '3d', the disc is depth-tested against the map's buildings. */
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  // Directions have no origin: the frame only has to keep east, north (Mercator y grows southward) and up.
  private origin = new THREE.Matrix4().makeScale(1, -1, 1);
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uColor: { value: rgb('') } }, transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide });
  private mesh: THREE.Mesh;

  constructor(options: SunDiscLayerOptions = {}) {
    this.id = options.id ?? 'sun-disc';
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.scene.add(this.mesh);
    this.setColor(options.color ?? '#ffefc2');
  }

  /** Sets the disc's color, '#rrggbb' (any other string gives '#ffefc2'). */
  setColor(color: string): void { this.material.uniforms.uColor.value = rgb(color); this.map?.triggerRepaint(); }

  /** The disc for a Sun direction; null (or its top under the horizon) draws nothing. */
  setSun(at: SunDiscAt | null): void {
    this.mesh.visible = !!at && at.visible;
    if (at && at.visible) {
      const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      discCorners(at.azimuth, at.altitude).forEach((c, i) => pos.setXYZ(i, c[0], c[1], c[2]));
      pos.needsUpdate = true;
    }
    this.map?.triggerRepaint();
  }

  /** The disc at an instant, seen from `lngLat`. */
  setTime(instant: Date, lngLat: readonly number[]): void { this.setSun(sunDiscAt(instant, lngLat)); }

  /** Whether the disc is drawn (false with the Sun under the horizon). */
  get visible(): boolean { return this.mesh.visible; }

  /** The MapLibre `CustomLayerInterface` hook when the layer is added: takes a Three.js renderer on the map's WebGL
   *  context. */
  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
  }

  /** The MapLibre `CustomLayerInterface` hook when the layer is removed: frees the disc's geometry and material on the
   *  GPU and releases the renderer. */
  onRemove(): void {
    disposeScene(this.scene);
    releaseMapRenderer(this.renderer);
    this.renderer = undefined;
    this.map = undefined;
  }

  /** The MapLibre `CustomLayerInterface` draw: draws the disc when it is visible. Nothing on the globe (from the start
   *  of the projection transition), where the map has no flat horizon. */
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput): void {
    if (!this.renderer || !this.map || !this.mesh.visible) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;   // on the globe the map has no flat horizon
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
