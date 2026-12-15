import { describe, expect, it } from 'vitest'
import { clampQuadToImage, defaultCorners, exportBaseName } from './wizardHelpers'

describe('wizardHelpers', () => {
  it('clamps quad points to image bounds', () => {
    const quad = [
      { x: -10, y: -5 },
      { x: 110, y: -1 },
      { x: 120, y: 220 },
      { x: -2, y: 210 },
    ] as const
    expect(clampQuadToImage([...quad] as any, 100, 200)).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 200 },
      { x: 0, y: 200 },
    ])
  })

  it('returns default inset corners for an image', () => {
    const corners = defaultCorners(1000, 800)
    expect(corners).toHaveLength(4)
    for (const p of corners) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(1000)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeLessThanOrEqual(800)
    }
    // inset means not at exact edge
    expect(corners[0].x).toBeGreaterThan(0)
    expect(corners[0].y).toBeGreaterThan(0)
  })

  it('sanitizes export base names', () => {
    expect(exportBaseName('My Doc 2026!')).toBe('My-Doc-2026-')
    expect(exportBaseName(undefined)).toBe('docura')
    expect(exportBaseName('')).toBe('docura')
    expect(exportBaseName('simple-name_1.2')).toBe('simple-name_1.2')
  })
})
