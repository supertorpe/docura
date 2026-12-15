import { isQuadConvex, orderQuad, quadArea, scaleQuad } from './geometry'
import type { DetectionResult, Point, Quad } from './types'

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function angleCos(a: Point, b: Point, c: Point): number {
  // cosine of angle at b
  const ab = { x: a.x - b.x, y: a.y - b.y }
  const cb = { x: c.x - b.x, y: c.y - b.y }
  const dot = ab.x * cb.x + ab.y * cb.y
  const mag = Math.hypot(ab.x, ab.y) * Math.hypot(cb.x, cb.y)
  if (mag === 0) return 1
  return Math.min(1, Math.max(-1, dot / mag))
}

function rectangularityScore(quad: Quad): number {
  // Ideal rectangle has cosines near 0 at all corners.
  const cosines = [0, 1, 2, 3].map((i) => {
    const a = quad[(i + 3) % 4]
    const b = quad[i]
    const c = quad[(i + 1) % 4]
    return Math.abs(angleCos(a, b, c))
  })
  const avg = cosines.reduce((s, v) => s + v, 0) / cosines.length
  return Math.max(0, 1 - avg) // 1 is perfect rectangle
}

function aspectScore(quad: Quad): number {
  const w1 = distance(quad[0], quad[1])
  const w2 = distance(quad[3], quad[2])
  const h1 = distance(quad[0], quad[3])
  const h2 = distance(quad[1], quad[2])
  const w = (w1 + w2) / 2
  const h = (h1 + h2) / 2
  if (w === 0 || h === 0) return 0
  const ratio = Math.max(w, h) / Math.min(w, h)
  // Common document ratios ~1.2-1.6; allow up to ~3 comfortably.
  if (ratio <= 2.2) return 1
  if (ratio >= 6) return 0.1
  return 1 - ((ratio - 2.2) / (6 - 2.2)) * 0.9
}

export function scoreQuad(quad: Quad, imageWidth: number, imageHeight: number): number {
  const imageArea = imageWidth * imageHeight
  if (imageArea <= 0) return 0
  if (!isQuadConvex(quad)) return 0

  const area = quadArea(quad)
  const areaRatio = area / imageArea
  // Prefer substantial quads but don't let area alone dominate.
  const areaScore = Math.min(1, areaRatio / 0.7)

  const rectScore = rectangularityScore(quad)
  const aspScore = aspectScore(quad)

  // Reject tiny or near-full-frame noise
  if (areaRatio < 0.03) return 0
  if (areaRatio > 0.995) return 0

  return areaScore * 0.35 + rectScore * 0.45 + aspScore * 0.2
}

type CvLike = any

function matToQuad(contour: CvLike): Point[] | null {
  const points: Point[] = []
  for (let i = 0; i < contour.rows; i++) {
    const x = contour.data32S[i * 2]
    const y = contour.data32S[i * 2 + 1]
    points.push({ x, y })
  }
  return points.length === 4 ? points : null
}

export function detectDocumentFromMat(
  cv: CvLike,
  srcMat: CvLike,
  originalWidth: number,
  originalHeight: number,
): DetectionResult {
  const mats: CvLike[] = []
  const track = <T,>(m: T): T => {
    mats.push(m)
    return m
  }

  try {
    const maxDim = 800
    const scale = Math.min(1, maxDim / Math.max(originalWidth, originalHeight))
    const procW = Math.max(1, Math.round(originalWidth * scale))
    const procH = Math.max(1, Math.round(originalHeight * scale))

    const resized = track(new cv.Mat())
    cv.resize(srcMat, resized, new cv.Size(procW, procH), 0, 0, cv.INTER_AREA)

    const gray = track(new cv.Mat())
    if (resized.channels() === 4) cv.cvtColor(resized, gray, cv.COLOR_RGBA2GRAY)
    else if (resized.channels() === 3) cv.cvtColor(resized, gray, cv.COLOR_RGB2GRAY)
    else resized.copyTo(gray)

    const blurred = track(new cv.Mat())
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0)

    const edges = track(new cv.Mat())
    cv.Canny(blurred, edges, 50, 150)

    const kernel = track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)))
    const dilated = track(new cv.Mat())
    cv.dilate(edges, dilated, kernel)

    const contours = track(new cv.MatVector())
    const hierarchy = track(new cv.Mat())
    cv.findContours(dilated, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE)

    let best: { quad: Quad; score: number } | null = null
    const minArea = procW * procH * 0.03

    for (let i = 0; i < contours.size(); i++) {
      const contour = track(contours.get(i))
      const peri = cv.arcLength(contour, true)
      const approx = track(new cv.Mat())
      cv.approxPolyDP(contour, approx, 0.02 * peri, true)
      if (approx.rows !== 4) continue
      if (!cv.isContourConvex(approx)) continue
      const area = Math.abs(cv.contourArea(approx))
      if (area < minArea) continue

      const pts = matToQuad(approx)
      if (!pts) continue
      const ordered = orderQuad(pts)
      const scaled = scaleQuad(ordered, procW, procH, originalWidth, originalHeight)
      // ensure within bounds
      const clamped = scaled.map((p) => ({
        x: Math.min(Math.max(p.x, 0), originalWidth),
        y: Math.min(Math.max(p.y, 0), originalHeight),
      })) as Quad
      const s = scoreQuad(clamped, originalWidth, originalHeight)
      if (s > 0 && (!best || s > best.score)) {
        best = { quad: clamped, score: s }
      }
    }

    if (!best || best.score < 0.25) {
      return { status: 'not-found', corners: null, confidence: best?.score ?? 0, width: originalWidth, height: originalHeight }
    }

    return {
      status: 'detected',
      corners: best.quad,
      confidence: Math.min(1, best.score),
      width: originalWidth,
      height: originalHeight,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Detection failed'
    return { status: 'error', corners: null, confidence: 0, width: originalWidth, height: originalHeight, message }
  } finally {
    for (const m of mats) {
      try {
        m.delete()
      } catch {
        // ignore
      }
    }
  }
}
