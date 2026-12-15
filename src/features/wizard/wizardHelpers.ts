import type { Quad } from '../detection/types'
import { defaultInsetQuad } from '../detection/geometry'

export function clampQuadToImage(quad: Quad, width: number, height: number): Quad {
  return quad.map((p) => ({
    x: Math.max(0, Math.min(width, p.x)),
    y: Math.max(0, Math.min(height, p.y)),
  })) as Quad
}

export function defaultCorners(width: number, height: number): Quad {
  return defaultInsetQuad(width, height)
}

export function exportBaseName(name: string | undefined): string {
  return (name || 'docura').replace(/[^a-zA-Z0-9._-]+/g, '-')
}
