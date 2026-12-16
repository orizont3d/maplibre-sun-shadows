// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The Sun's path over the map: the day's arc and the solstices' on a dome round a place, a disc at every full hour with
// its number, an eclipse's phases as a string of small discs (the Moon cut out of each), and the Sun at the clock's
// moment. The discs turn to face the camera each frame. Drawn with Three.js in MapLibre's own WebGL context.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { disposeScene, drawLayer, localFrame, mapRenderer, releaseMapRenderer } from '@orizont3d/maplibre-three-models';
import { sunArcs, sunDiscs, type ArcDisc, type SunArcOptions } from '../sky.js';

/** The colors of a `SunArcLayer`, as color strings. */
export interface SunArcColors {
  /** The arcs: the day's, the solstices' and the horizon circle. */
  arc: string;
  /** The Sun's discs. */
  sun: string;
  /** The hour labels. */
  ink: string;
  /** The outline around the hour labels. */
  sky: string
}
/** The default colors of a `SunArcLayer`. */
export const SUN_ARC_COLORS: SunArcColors = { arc: '#e8a33d', sun: '#ffc53d', ink: '#1d1d1d', sky: '#ffffff' };

/** Options of the `SunArcLayer` constructor. */
export interface SunArcLayerOptions extends SunArcOptions {
  /** The layer's id in the map's style. Default 'sun-arc'. */
  id?: string;
  /** The place the dome stands on, [lng, lat]. */
  center: [number, number];
  /** Its IANA time zone (the hours on the discs are its clock). */
  timeZone: string;
  /** The colors that differ from `SUN_ARC_COLORS`. */
  colors?: Partial<SunArcColors>;
}

/** A disc's picture: the Sun (with the Moon cut out during an eclipse) and the hour under it. */
function discTexture(d: ArcDisc, c: SunArcColors): THREE.CanvasTexture {
  const W = 128, H = d.label ? 168 : 128, r = 52;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = c.sun;
  g.beginPath(); g.arc(W / 2, 64, r, 0, Math.PI * 2); g.fill();
  if (d.moon) {
    // As seen from the place facing the Sun: east on the left.
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(W / 2 - d.moon.dx * r, 64 - d.moon.dy * r, d.moon.r * r, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = c.sun; g.lineWidth = 3;
    g.beginPath(); g.arc(W / 2, 64, r, 0, Math.PI * 2); g.stroke();
  }
  if (d.label) {
    g.font = '600 34px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.lineWidth = 6; g.strokeStyle = c.sky; g.strokeText(d.label, W / 2, H - 6);
    g.fillStyle = c.ink; g.fillText(d.label, W / 2, H - 6);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The Sun's path over a place: a MapLibre custom layer drawn with Three.js in the map's own WebGL context. Empty
 *  until `setTime` (or `setArcs`, `setDiscs` and `setNow`) fills it. */
export class SunArcLayer implements CustomLayerInterface {
  /** The MapLibre `CustomLayerInterface` id: the `id` of the options, default 'sun-arc'. */
  readonly id: string;
  /** The MapLibre `CustomLayerInterface` type: always 'custom'. */
  readonly type = 'custom' as const;
  /** The MapLibre `CustomLayerInterface` rendering mode: '3d', the arcs and discs share the map's depth buffer. */
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private arcs = new THREE.Group();
  private discs = new THREE.Group();
  private options: SunArcLayerOptions;
  private colors: SunArcColors;
  private radius: number;
  private now?: THREE.Mesh;
  private nowKey = '';
  private dayKey = '';

  constructor(options: SunArcLayerOptions) {
    this.id = options.id ?? 'sun-arc';
    this.options = { ...options };
    this.radius = options.radius ?? 900;
    this.colors = { ...SUN_ARC_COLORS, ...options.colors };
    localFrame(options.center, this.origin);
    this.scene.add(this.arcs, this.discs);
  }

  /** The arcs and discs for a local time ('YYYY-MM-DDTHH:MM'): the day's arcs are rebuilt only when the day changes. */
  setTime(localTime: string): void {
    const { center, timeZone } = this.options;
    const discs = sunDiscs(localTime, center, timeZone, this.options);
    const day = localTime.slice(0, 10);
    if (day !== this.dayKey) {
      this.dayKey = day;
      const arcs = sunArcs(day, center, timeZone, this.options);
      this.setArcs(arcs.day, arcs.solstices);
      this.setDiscs(discs.filter((d) => d.kind !== 'now'));
    }
    this.setNow(discs.find((d) => d.kind === 'now') ?? null);
  }

  /** The day's arc and the solstices' (local meters), with the horizon circle the dome stands on. */
  setArcs(day: [number, number, number][], solstices: [number, number, number][][]): void {
    disposeScene(this.arcs);
    this.arcs.clear();
    const color = this.colors.arc;
    const line = (pts: [number, number, number][], opacity: number) => {
      if (pts.length < 2) return;
      const geo = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p)));
      const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      l.frustumCulled = false;
      this.arcs.add(l);
    };
    line(day, 0.95);
    for (const s of solstices) line(s, 0.3);
    line(Array.from({ length: 97 }, (_, i) => [Math.cos((i / 96) * Math.PI * 2) * this.radius, Math.sin((i / 96) * Math.PI * 2) * this.radius, 0.5] as [number, number, number]), 0.35);
    this.map?.triggerRepaint();
  }

  /** Replaces the discs on the dome (hours and eclipse phases) with `discs`; each turns to face the camera. */
  setDiscs(discs: ArcDisc[]): void {
    disposeScene(this.discs, true);
    this.discs.clear();
    for (const d of discs) {
      const size = this.radius * (d.kind === 'now' ? 0.09 : d.kind === 'hour' ? 0.055 : 0.035);
      const tex = discTexture(d, this.colors);
      const aspect = (tex.image as HTMLCanvasElement).height / (tex.image as HTMLCanvasElement).width;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size * aspect), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      // The disc's center on the arc: the hour sits below it.
      mesh.position.set(d.at[0], d.at[1], d.at[2] - (d.label ? (size * (aspect - 1)) / 2 : 0));
      mesh.frustumCulled = false;
      this.discs.add(mesh);
    }
    this.map?.triggerRepaint();
  }

  /** The Sun at the clock's moment: moved, and redrawn only when the Moon over it changes; null hides it. */
  setNow(d: ArcDisc | null): void {
    if (!d) { if (this.now) this.now.visible = false; this.map?.triggerRepaint(); return; }
    const key = d.moon ? d.moon.obscured.toFixed(3) : '-';
    if (!this.now || key !== this.nowKey) {
      if (this.now) { disposeScene(this.now, true); this.scene.remove(this.now); }
      const size = this.radius * 0.09;
      this.now = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: discTexture(d, this.colors), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      this.now.frustumCulled = false;
      this.scene.add(this.now);
      this.nowKey = key;
    }
    this.now.visible = true;
    this.now.position.set(...d.at);
    this.map?.triggerRepaint();
  }

  /** The MapLibre `CustomLayerInterface` hook when the layer is added: takes a Three.js renderer on the map's WebGL
   *  context. */
  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
  }

  /** The MapLibre `CustomLayerInterface` hook when the layer is removed: frees the scene's geometries, materials and
   *  textures on the GPU and releases the renderer. */
  onRemove(): void {
    disposeScene(this.scene, true);
    releaseMapRenderer(this.renderer);
    this.renderer = undefined;
    this.map = undefined;
  }

  /** The MapLibre `CustomLayerInterface` draw: turns every disc to face the camera and draws the scene. Mercator only:
   *  nothing is drawn on the globe (from the start of the projection transition). */
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput): void {
    if (!this.renderer || !this.map) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;   // Mercator only (see Limits)
    // Every disc faces the camera: its normal against the view direction, its top toward the screen's top.
    const b = this.map.getBearing() * (Math.PI / 180), p = this.map.getPitch() * (Math.PI / 180);
    const toward = new THREE.Vector3(-Math.sin(b) * Math.sin(p), -Math.cos(b) * Math.sin(p), Math.cos(p));
    const up = new THREE.Vector3(Math.sin(b) * Math.cos(p), Math.cos(b) * Math.cos(p), Math.sin(p)).normalize();
    for (const o of [...this.discs.children, ...(this.now ? [this.now] : [])]) { o.up.copy(up); o.lookAt(o.position.clone().add(toward)); }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
