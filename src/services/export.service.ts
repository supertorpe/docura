import { PDFDocument, PageSizes, rgb } from 'pdf-lib'
import { canvasToBlob, renderProcessedCanvas, sameCorners, EXPORT_JPEG_QUALITY } from './renderProcessed'
import { defaultProcessingSettings } from '../models/processing'
import type { OriginalImage } from '../models/image'
import type { PageDraft } from '../models/detection'
import type { ProcessedPage } from '../models/processing'
import { ZipBuilder } from './zip'

export type PdfPageSize = 'a4' | 'letter' | 'fit'
export interface PdfOptions {
  pageSize: PdfPageSize
  orientation: 'portrait' | 'landscape'
  marginMm: number
  quality?: number
}

function finalCorners(draft?: PageDraft, processed?: ProcessedPage) {
  return draft?.corners ?? processed?.corners
}

function processedBlobForExport(processed?: ProcessedPage, draft?: PageDraft): Blob | undefined {
  const blob = processed?.processedBlob ?? processed?.previewBlob
  if (!blob || !processed) return undefined
  const corners = finalCorners(draft, processed)
  if (!corners) return undefined
  // Invalidate cached image when corners changed.
  if (!sameCorners(processed.corners, corners)) return undefined
  return blob
}

async function renderPageCanvas(image: OriginalImage, draft?: PageDraft, processed?: ProcessedPage): Promise<HTMLCanvasElement> {
  const corners = finalCorners(draft, processed)
  if (corners) {
    return renderProcessedCanvas(image.blob, corners, processed?.settings ?? defaultProcessingSettings)
  }
  // No detection/corners available: keep a safe fallback.
  const bitmap = await createImageBitmap(image.blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not supported')
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  return canvas
}

export async function exportPageBlob(
  image: OriginalImage,
  draft?: PageDraft,
  processed?: ProcessedPage,
  type: 'image/png' | 'image/jpeg' = 'image/jpeg',
  quality = EXPORT_JPEG_QUALITY,
): Promise<Blob> {
  const cached = processedBlobForExport(processed, draft)
  if (cached && type === 'image/jpeg') return cached
  const canvas = await renderPageCanvas(image, draft, processed)
  return canvasToBlob(canvas, type, type === 'image/jpeg' ? quality : undefined)
}

function pageSizePoints(size: PdfPageSize, orientation: 'portrait' | 'landscape'): [number, number] {
  const base = size === 'letter' ? PageSizes.Letter : PageSizes.A4
  const [w, h] = base
  if (orientation === 'landscape') return [h, w]
  return [w, h]
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

async function blobToJpegBytes(blob: Blob, quality = 0.92): Promise<Uint8Array> {
  if (blob.type === 'image/jpeg') return new Uint8Array(await blob.arrayBuffer())
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not supported')
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const jpg = await canvasToBlob(canvas, 'image/jpeg', quality)
  return new Uint8Array(await jpg.arrayBuffer())
}

export async function exportPdfBlob(
  pages: Array<{ image: OriginalImage; draft?: PageDraft; processed?: ProcessedPage }>,
  options: PdfOptions,
  onProgress?: (current: number, total: number) => void,
): Promise<Blob> {
  const pdf = await PDFDocument.create()
  const margin = Math.max(0, options.marginMm) * 72 / 25.4
  const quality = options.quality ?? EXPORT_JPEG_QUALITY

  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length)
    await yieldToUi()
    const page = pages[i]
    const sourceBlob = processedBlobForExport(page.processed, page.draft) ?? await (async () => {
      const canvas = await renderPageCanvas(page.image, page.draft, page.processed)
      return canvasToBlob(canvas, 'image/jpeg', quality)
    })()
    const bytes = await blobToJpegBytes(sourceBlob, quality)
    const embedded = await pdf.embedJpg(bytes)

    let pageW: number
    let pageH: number
    if (options.pageSize === 'fit') {
      pageW = embedded.width + margin * 2
      pageH = embedded.height + margin * 2
    } else {
      ;[pageW, pageH] = pageSizePoints(options.pageSize, options.orientation)
    }

    const pdfPage = pdf.addPage([pageW, pageH])
    const maxW = Math.max(1, pageW - margin * 2)
    const maxH = Math.max(1, pageH - margin * 2)
    const scale = Math.min(maxW / embedded.width, maxH / embedded.height)
    const drawW = embedded.width * scale
    const drawH = embedded.height * scale
    const x = (pageW - drawW) / 2
    const y = (pageH - drawH) / 2
    pdfPage.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) })
    pdfPage.drawImage(embedded, { x, y, width: drawW, height: drawH })
  }

  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

export async function exportZipBlob(
  pages: Array<{ image: OriginalImage; draft?: PageDraft; processed?: ProcessedPage }>,
  onProgress?: (current: number, total: number) => void,
  quality = EXPORT_JPEG_QUALITY,
): Promise<Blob> {
  const zip = new ZipBuilder()
  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length)
    await yieldToUi()
    const page = pages[i]
    const blob = processedBlobForExport(page.processed, page.draft) ?? await (async () => {
      const canvas = await renderPageCanvas(page.image, page.draft, page.processed)
      return canvasToBlob(canvas, 'image/jpeg', quality)
    })()
    const jpegBytes = await blobToJpegBytes(blob, quality)
    const paddedIndex = (i + 1).toString().padStart(3, '0')
    zip.addFile(`page-${paddedIndex}.jpg`, jpegBytes)
  }
  return zip.build()
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function shareBlob(blob: Blob, filename: string, title: string): Promise<boolean> {
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' })
  if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
    await navigator.share({ files: [file], title })
    return true
  }
  return false
}
