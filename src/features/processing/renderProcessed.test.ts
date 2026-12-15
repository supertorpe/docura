import { describe, it, expect } from 'vitest'
import { applyFilters } from '../../services/renderProcessed'
import type { ProcessingSettings } from './types'

function makeCtx(pixels: number[], width: number, height: number) {
  const data = new Uint8ClampedArray(pixels)
  const imageData = { data, width, height } as unknown as ImageData
  let put: ImageData | null = null
  const ctx = {
    getImageData: (_x: number, _y: number, _w: number, _h: number) => imageData,
    putImageData: (img: ImageData) => { put = img },
  } as unknown as CanvasRenderingContext2D
  return { ctx, imageData, getPut: () => put }
}

const base: ProcessingSettings = { rotation: 0, enhancement: 'original', brightness: 0, contrast: 0 }

describe('applyFilters (safety net)', () => {
  it('leaves original pixels unchanged with default settings', () => {
    const { ctx, imageData } = makeCtx([10, 20, 30, 255, 40, 50, 60, 255], 2, 1)
    applyFilters(ctx, 2, 1, base)
    expect(Array.from(imageData.data)).toEqual([10, 20, 30, 255, 40, 50, 60, 255])
  })

  it('applies grayscale using luminance weights', () => {
    const { ctx, imageData } = makeCtx([100, 150, 200, 255], 1, 1)
    applyFilters(ctx, 1, 1, { ...base, enhancement: 'grayscale' })
    const gray = Math.round(0.299 * 100 + 0.587 * 150 + 0.114 * 200)
    expect(Array.from(imageData.data)).toEqual([gray, gray, gray, 255])
  })

  it('applies B/W threshold at 160 on grayscale value', () => {
    const { ctx: ctxLow, imageData: low } = makeCtx([100, 100, 100, 255], 1, 1)
    applyFilters(ctxLow, 1, 1, { ...base, enhancement: 'bw' })
    expect(Array.from(low.data)).toEqual([0, 0, 0, 255])

    const { ctx: ctxHigh, imageData: high } = makeCtx([200, 200, 200, 255], 1, 1)
    applyFilters(ctxHigh, 1, 1, { ...base, enhancement: 'bw' })
    expect(Array.from(high.data)).toEqual([255, 255, 255, 255])
  })

  it('applies enhanced mode as 30% gray + 70% original color', () => {
    const { ctx, imageData } = makeCtx([100, 150, 200, 255], 1, 1)
    applyFilters(ctx, 1, 1, { ...base, enhancement: 'enhanced' })
    const gray = 0.299 * 100 + 0.587 * 150 + 0.114 * 200
    const r = Math.round(gray * 0.3 + 100 * 0.7)
    const g = Math.round(gray * 0.3 + 150 * 0.7)
    const b = Math.round(gray * 0.3 + 200 * 0.7)
    expect(Array.from(imageData.data)).toEqual([r, g, b, 255])
  })

  it('applies brightness and contrast adjustments', () => {
    const { ctx, imageData } = makeCtx([100, 100, 100, 255], 1, 1)
    const brightness = 20
    const contrast = 10
    const factor = (259 * (contrast + 255)) / (255 * (259 - contrast))
    applyFilters(ctx, 1, 1, { ...base, brightness, contrast })
    const expected = Math.round(factor * (100 - 128) + 128 + brightness)
    expect(Array.from(imageData.data)).toEqual([expected, expected, expected, 255])
  })

  it('clamps output to 0..255', () => {
    const { ctx, imageData } = makeCtx([250, 5, 128, 255], 1, 1)
    applyFilters(ctx, 1, 1, { ...base, brightness: 100, contrast: 100 })
    expect(imageData.data[0]).toBe(255)
    expect(imageData.data[1]).toBe(0)
    expect(imageData.data[2]).toBeGreaterThanOrEqual(0)
    expect(imageData.data[2]).toBeLessThanOrEqual(255)
    expect(imageData.data[3]).toBe(255)
  })
})
