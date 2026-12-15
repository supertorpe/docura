import type { Quad } from '../models/detection'

function dist(a: {x:number;y:number}, b:{x:number;y:number}): number {
  return Math.hypot(a.x-b.x, a.y-b.y)
}

export function computeWarpSize(quad: Quad): { width: number; height: number } {
  const [tl, tr, br, bl] = quad
  const widthTop = dist(tl, tr)
  const widthBottom = dist(bl, br)
  const heightLeft = dist(tl, bl)
  const heightRight = dist(tr, br)
  const width = Math.max(1, Math.round(Math.max(widthTop, widthBottom)))
  const height = Math.max(1, Math.round(Math.max(heightLeft, heightRight)))
  const maxDim = 2500
  const scale = Math.min(1, maxDim / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

// Solve 8x8 linear system Ah=b via Gaussian elimination
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r
    if (Math.abs(M[pivot][col]) < 1e-12) return null
    ;[M[col], M[pivot]] = [M[pivot], M[col]]
    const div = M[col][col]
    for (let k = col; k <= n; k++) M[col][k] /= div
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const factor = M[r][col]
      if (factor === 0) continue
      for (let k = col; k <= n; k++) M[r][k] -= factor * M[col][k]
    }
  }
  return M.map((row) => row[n])
}

// Homography mapping src (quad) -> dst (rectangle)
function homography(src: Quad, dst: Quad): number[] | null {
  // h8 = 1
  const A: number[][] = []
  const b: number[] = []
  for (let i = 0; i < 4; i++) {
    const x = src[i].x, y = src[i].y
    const u = dst[i].x, v = dst[i].y
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y])
    b.push(u)
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y])
    b.push(v)
  }
  const h = solve(A, b)
  if (!h) return null
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1]
}


function mapPoint(H: number[], x: number, y: number): { x: number; y: number } {
  const w = H[6]*x + H[7]*y + H[8]
  return { x: (H[0]*x + H[1]*y + H[2]) / w, y: (H[3]*x + H[4]*y + H[5]) / w }
}

function bilinear(src: ImageData, x: number, y: number): [number, number, number, number] {
  const w = src.width, h = src.height
  const x0 = Math.floor(x), y0 = Math.floor(y)
  const x1 = Math.min(x0 + 1, w - 1), y1 = Math.min(y0 + 1, h - 1)
  const dx = x - x0, dy = y - y0
  if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= h) return [255,255,255,255]
  const i00 = (y0*w + x0)*4
  const i10 = (y0*w + x1)*4
  const i01 = (y1*w + x0)*4
  const i11 = (y1*w + x1)*4
  const d = src.data
  const out: [number,number,number,number] = [0,0,0,0]
  for (let c = 0; c < 4; c++) {
    const v00 = d[i00+c], v10 = d[i10+c], v01 = d[i01+c], v11 = d[i11+c]
    out[c] = v00*(1-dx)*(1-dy) + v10*dx*(1-dy) + v01*(1-dx)*dy + v11*dx*dy
  }
  return out
}

export async function warpPerspectivePure(imageBlob: Blob, quad: Quad): Promise<{ width: number; height: number; data: Uint8ClampedArray }> {
  const bitmap = await createImageBitmap(imageBlob)
  const srcCanvas = document.createElement('canvas')
  srcCanvas.width = bitmap.width
  srcCanvas.height = bitmap.height
  const sctx = srcCanvas.getContext('2d')
  if (!sctx) throw new Error('Canvas not supported')
  sctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const srcData = sctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height)

  const { width, height } = computeWarpSize(quad)
  const dstQuad: Quad = [{x:0,y:0},{x:width,y:0},{x:width,y:height},{x:0,y:height}]
  // map dst -> src for sampling
  const H = homography(dstQuad, quad)
  if (!H) throw new Error('Invalid perspective transform')

  const out = new ImageData(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sp = mapPoint(H, x, y)
      const [r,g,b,a] = bilinear(srcData, sp.x, sp.y)
      const i = (y*width + x)*4
      out.data[i]=r; out.data[i+1]=g; out.data[i+2]=b; out.data[i+3]=a
    }
  }
  return { width, height, data: out.data }
}
