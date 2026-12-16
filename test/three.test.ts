// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { SunDiscLayer } from '../src/three/sun-disc-layer.js';
import { SunArcLayer } from '../src/three/sun-arc-layer.js';

describe('the Three.js sky layers (no WebGL: state only)', () => {
  it('the disc is hidden at night and shown by day; render without a map draws nothing', () => {
    const d = new SunDiscLayer({ id: 'disc' });
    expect(d.id).toBe('disc');
    d.setSun({ azimuth: 180, altitude: 30, top: 30.27, bottom: 29.73, visible: true });
    expect(d.visible).toBe(true);
    d.setSun(null);
    expect(d.visible).toBe(false);
    expect(() => d.render({} as WebGL2RenderingContext, {} as never)).not.toThrow();
  });

  it('the arc layer is a 3D custom layer', () => {
    const a = new SunArcLayer({ center: [23.59, 46.77], timeZone: 'Europe/Bucharest' });
    expect(a.type).toBe('custom');
    expect(a.renderingMode).toBe('3d');
    expect(a.id).toBe('sun-arc');
  });
});
