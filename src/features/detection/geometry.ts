import type { Point, Quad } from './types'

export function clampPointToImage(point: Point, width: number, height: number): Point {
  return {
    x: Math.min(Math.max(point.x, 0), width),
    y: Math.min(Math.max(point.y, 0), height),
  }
}

export function isQuadInBounds(quad: Quad, width: number, height: number): boolean {
  return quad.every((p) => p.x >= 0 && p.y >= 0 && p.x <= width && p.y <= height)
}

export function quadArea(quad: Quad): number {
  let area = 0
  for (let i = 0; i < quad.length; i++) {
    const j = (i + 1) % quad.length
    area += quad[i].x * quad[j].y - quad[j].x * quad[i].y
  }
  return Math.abs(area) / 2
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
}

export function isQuadConvex(quad: Quad): boolean {
  let sign = 0
  for (let i = 0; i < quad.length; i++) {
    const o = quad[i]
    const a = quad[(i + 1) % quad.length]
    const b = quad[(i + 2) % quad.length]
    const c = cross(o, a, b)
    if (c === 0) continue
    const s = Math.sign(c)
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return sign !== 0
}

function segmentsIntersect(p1: Point, p2: Point, p3: Point, p4: Point): boolean {
  const d1 = cross(p3, p4, p1)
  const d2 = cross(p3, p4, p2)
  const d3 = cross(p1, p2, p3)
  const d4 = cross(p1, p2, p4)

  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true
  }
  // Collinear cases are treated as invalid for document quads.
  const onSegment = (p: Point, q: Point, r: Point): boolean =>
    q.x <= Math.max(p.x, r.x) && q.x >= Math.min(p.x, r.x) && q.y <= Math.max(p.y, r.y) && q.y >= Math.min(p.y, r.y)
  if (d1 === 0 && onSegment(p3, p1, p4)) return true
  if (d2 === 0 && onSegment(p3, p2, p4)) return true
  if (d3 === 0 && onSegment(p1, p3, p2)) return true
  if (d4 === 0 && onSegment(p1, p4, p2)) return true
  return false
}

export function isQuadSelfIntersecting(quad: Quad): boolean {
  // Check non-adjacent edges: (0-1)-(2-3) and (1-2)-(3-0)
  return segmentsIntersect(quad[0], quad[1], quad[2], quad[3]) || segmentsIntersect(quad[1], quad[2], quad[3], quad[0])
}

export function isQuadValid(
  quad: Quad,
  width: number,
  height: number,
  minAreaRatio = 0.02,
): boolean {
  if (!isQuadInBounds(quad, width, height)) return false
  if (isQuadSelfIntersecting(quad)) return false
  if (!isQuadConvex(quad)) return false
  const area = quadArea(quad)
  const minArea = width * height * minAreaRatio
  return area >= minArea
}

export function orderQuad(points: Point[]): Quad {
  if (points.length !== 4) {
    throw new Error('orderQuad expects exactly 4 points')
  }
  const sorted = [...points]
  const bySum = [...sorted].sort((a, b) => (a.x + a.y) - (b.x + b.y))
  const byDiff = [...sorted].sort((a, b) => (a.y - a.x) - (b.y - b.x))
  const tl = bySum[0]
  const br = bySum[3]
  const tr = byDiff[0]
  const bl = byDiff[3]
  return [tl, tr, br, bl]
}

export function scaleQuad(
  quad: Quad,
  fromWidth: number,
  fromHeight: number,
  toWidth: number,
  toHeight: number,
): Quad {
  const sx = toWidth / fromWidth
  const sy = toHeight / fromHeight
  return quad.map((p) => ({ x: p.x * sx, y: p.y * sy })) as Quad
}

export function defaultInsetQuad(width: number, height: number, insetRatio = 0.08): Quad {
  const insetX = width * insetRatio
  const insetY = height * insetRatio
  return [
    { x: insetX, y: insetY },
    { x: width - insetX, y: insetY },
    { x: width - insetX, y: height - insetY },
    { x: insetX, y: height - insetY },
  ]
}
