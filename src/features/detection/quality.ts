export type QualityHint = 'dark' | 'blurry' | null

export async function detectQualityHint(blob: Blob): Promise<QualityHint> {
  try {
    const bitmap = await createImageBitmap(blob)
    const max = 256
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
    const w = Math.max(1, Math.round(bitmap.width * scale))
    const h = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) { bitmap.close(); return null }
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    const data = ctx.getImageData(0, 0, w, h).data

    let sum = 0
    let count = 0
    const gray = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
        gray[y * w + x] = g
        sum += g
        count++
      }
    }
    const mean = sum / Math.max(1, count)
    if (mean < 45) return 'dark'

    // simple Laplacian variance
    let lapSum = 0
    let lapSum2 = 0
    let lapCount = 0
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const c = gray[y * w + x]
        const lap = (gray[y * w + (x - 1)] + gray[y * w + (x + 1)] + gray[(y - 1) * w + x] + gray[(y + 1) * w + x] - 4 * c)
        lapSum += lap
        lapSum2 += lap * lap
        lapCount++
      }
    }
    const lapMean = lapSum / Math.max(1, lapCount)
    const variance = lapSum2 / Math.max(1, lapCount) - lapMean * lapMean
    if (variance < 80) return 'blurry'
    return null
  } catch {
    return null
  }
}
