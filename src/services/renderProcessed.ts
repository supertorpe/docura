import type { Quad } from '../models/detection'
import type { ProcessingSettings } from '../models/processing'
import { warpPerspectivePure } from './warpPerspectivePure'

const BW_THRESHOLD = 160
const PREVIEW_JPEG_QUALITY = 0.85
export const EXPORT_JPEG_QUALITY = 0.92
export const THUMBNAIL_MAX_SIZE = 480
export const THUMBNAIL_JPEG_QUALITY = 0.8

export function cornersKey(corners: Quad): string {
  return corners.map((p) => `${Math.round(p.x * 100) / 100},${Math.round(p.y * 100) / 100}`).join('|')
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

export function applyFilters(ctx: CanvasRenderingContext2D, width: number, height: number, settings: ProcessingSettings): void {
  const imageData = ctx.getImageData(0, 0, width, height)
  const d = imageData.data
  const brightness = settings.brightness
  const contrast = settings.contrast
  const factor = (259 * (contrast + 255)) / (255 * (259 - contrast))
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i]
    let g = d[i + 1]
    let b = d[i + 2]
    if (settings.enhancement === 'grayscale' || settings.enhancement === 'bw' || settings.enhancement === 'enhanced') {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b
      if (settings.enhancement === 'grayscale') {
        r = g = b = gray
      } else if (settings.enhancement === 'bw') {
        const v = gray > BW_THRESHOLD ? 255 : 0
        r = g = b = v
      } else {
        r = gray * 0.3 + r * 0.7
        g = gray * 0.3 + g * 0.7
        b = gray * 0.3 + b * 0.7
      }
    }
    r = factor * (r - 128) + 128 + brightness
    g = factor * (g - 128) + 128 + brightness
    b = factor * (b - 128) + 128 + brightness
    d[i] = clamp(r, 0, 255)
    d[i + 1] = clamp(g, 0, 255)
    d[i + 2] = clamp(b, 0, 255)
  }
  ctx.putImageData(imageData, 0, 0)
}

export async function renderProcessedCanvas(
  imageBlob: Blob,
  corners: Quad,
  settings: ProcessingSettings,
): Promise<HTMLCanvasElement> {
  const warped = await warpPerspectivePure(imageBlob, corners)
  const base = document.createElement('canvas')
  base.width = warped.width
  base.height = warped.height
  const bctx = base.getContext('2d')
  if (!bctx) throw new Error('Canvas not supported')
  const imgData = new ImageData(new Uint8ClampedArray(warped.data), warped.width, warped.height)
  bctx.putImageData(imgData, 0, 0)

  const rot = settings.rotation
  const swap = rot === 90 || rot === 270
  const canvas = document.createElement('canvas')
  canvas.width = swap ? warped.height : warped.width
  canvas.height = swap ? warped.width : warped.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not supported')
  ctx.save()
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((rot * Math.PI) / 180)
  ctx.drawImage(base, -warped.width / 2, -warped.height / 2)
  ctx.restore()
  applyFilters(ctx, canvas.width, canvas.height, settings)
  return canvas
}

export async function canvasToBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg', quality = EXPORT_JPEG_QUALITY): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
  if (!blob) throw new Error('Export failed')
  return blob
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

export async function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = PREVIEW_JPEG_QUALITY): Promise<Blob | undefined> {
  return await new Promise<Blob | undefined>((resolve) => canvas.toBlob((b) => resolve(b ?? undefined), 'image/jpeg', quality))
}

export async function renderThumbnailBlob(source: HTMLCanvasElement, maxSize = THUMBNAIL_MAX_SIZE): Promise<Blob | undefined> {
  const scale = Math.min(1, maxSize / Math.max(source.width, source.height))
  const width = Math.max(1, Math.round(source.width * scale))
  const height = Math.max(1, Math.round(source.height * scale))
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.drawImage(source, 0, 0, width, height)
  return canvasToJpegBlob(canvas, THUMBNAIL_JPEG_QUALITY)
}

export function sameCorners(a: Quad, b: Quad): boolean {
  return cornersKey(a) === cornersKey(b)
}

export function sameSettings(a: ProcessingSettings, b: ProcessingSettings): boolean {
  return a.rotation === b.rotation
    && a.enhancement === b.enhancement
    && a.brightness === b.brightness
    && a.contrast === b.contrast
}
