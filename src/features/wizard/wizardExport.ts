import type { OriginalImage } from '../../models/image'
import type { PageDraft } from '../../models/detection'
import type { ProcessedPage } from '../../models/processing'
import type { DocumentRecord } from '../../models/document'
import { safeGet, safeSet } from '../../lib/storage'

export type ExportPage = {
  image: OriginalImage
  draft?: PageDraft
  processed?: ProcessedPage
}

export type ExportFormat = 'pdf' | 'zip' | 'images'

export type ExportResult = {
  files: File[]
  blobs: Blob[]
  names: string[]
}

export type ExportOptions = {
  pageSize: 'a4' | 'letter' | 'fit'
  orientation: 'portrait' | 'landscape'
  marginMm: number
  quality: number
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  pageSize: 'a4',
  orientation: 'portrait',
  marginMm: 10,
  quality: 0.92,
}

const EXPORT_OPTIONS_KEY = 'docura.exportOptions'

export function loadExportOptions(): ExportOptions {
  const raw = safeGet(EXPORT_OPTIONS_KEY)
  if (!raw) return { ...DEFAULT_EXPORT_OPTIONS }
  try {
    const parsed = JSON.parse(raw) as Partial<ExportOptions>
    const pageSize = parsed.pageSize === 'a4' || parsed.pageSize === 'letter' || parsed.pageSize === 'fit' ? parsed.pageSize : DEFAULT_EXPORT_OPTIONS.pageSize
    const orientation = parsed.orientation === 'portrait' || parsed.orientation === 'landscape' ? parsed.orientation : DEFAULT_EXPORT_OPTIONS.orientation
    const marginMm = typeof parsed.marginMm === 'number' && Number.isFinite(parsed.marginMm) ? Math.min(50, Math.max(0, parsed.marginMm)) : DEFAULT_EXPORT_OPTIONS.marginMm
    const quality = typeof parsed.quality === 'number' && Number.isFinite(parsed.quality) ? Math.min(1, Math.max(0.5, parsed.quality)) : DEFAULT_EXPORT_OPTIONS.quality
    return { pageSize, orientation, marginMm, quality }
  } catch {
    return { ...DEFAULT_EXPORT_OPTIONS }
  }
}

export function saveExportOptions(options: ExportOptions): void {
  safeSet(EXPORT_OPTIONS_KEY, JSON.stringify(options))
}

export function assembleExportPages(
  doc: DocumentRecord | undefined,
  images: OriginalImage[],
  drafts: PageDraft[],
  processing: ProcessedPage[],
): ExportPage[] {
  if (!doc) return []
  const byId = new Map(images.map((i) => [i.id, i]))
  return doc.pageIds
    .map((id) => {
      const image = byId.get(id)
      if (!image) return null
      return {
        image,
        draft: drafts.find((d) => d.imageId === id),
        processed: processing.find((p) => p.imageId === id),
      }
    })
    .filter(Boolean) as ExportPage[]
}

export function exportFileName(baseName: string, index: number, blob: Blob): string {
  const ext = blob.type === 'image/png' ? 'png' : 'jpg'
  return `${baseName}-${index + 1}.${ext}`
}
