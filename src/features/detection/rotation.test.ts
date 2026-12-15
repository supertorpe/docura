import { describe, it, expect } from 'vitest';
import { rotateQuad } from './rotation';
import type { Quad } from './types';

describe('rotateQuad', () => {
  it('should rotate a quad clockwise and preserve output orientation', () => {
    const quad: Quad = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }];
    const width = 100;
    const height = 50;
    const result = rotateQuad(quad, width, height, 'cw');

    expect(result.width).toBe(50);
    expect(result.height).toBe(100);
    // Positions remapped to rotated image, and corner order shifted so the
    // warped output follows the image rotation (instead of canceling it out).
    expect(result.quad).toEqual([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 100 },
      { x: 0, y: 100 }
    ]);
  });

  it('should rotate a quad counter-clockwise and preserve output orientation', () => {
    const quad: Quad = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }];
    const width = 100;
    const height = 50;
    const result = rotateQuad(quad, width, height, 'ccw');

    expect(result.width).toBe(50);
    expect(result.height).toBe(100);
    expect(result.quad).toEqual([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 100 },
      { x: 0, y: 100 }
    ]);
  });
});
