import { createSignal } from 'solid-js'
import { loadDocumentExportData } from '../../services/document-actions'
import { assembleExportPages, exportFileName, loadExportOptions, saveExportOptions, type ExportFormat, type ExportOptions } from './wizardExport'
import { exportBaseName } from './wizardHelpers'

export function createWizardExport(opts: {
  getTargetDocumentId: () => string | null
  getPendingNewDocName: () => string
  reportPersistError: (err: unknown) => void
}) {
  const [exportMenu, setExportMenu] = createSignal<'export' | 'share' | null>(null)
  const [exporting, setExporting] = createSignal<{ format: ExportFormat; current: number; total: number } | null>(null)
  const [shareFeedback, setShareFeedback] = createSignal<string | null>(null)
  const [exportOptions, setExportOptionsState] = createSignal<ExportOptions>(loadExportOptions())
  const [pendingPdfAction, setPendingPdfAction] = createSignal<'export' | 'share' | null>(null)

  function setExportOptions(next: ExportOptions) {
    setExportOptionsState(next)
    saveExportOptions(next)
  }

  async function collectExportPages() {
    const docId = opts.getTargetDocumentId()
    if (!docId) return []
    const data = await loadDocumentExportData(docId)
    if (!data) return []
    return assembleExportPages(data.doc, data.images, data.drafts, data.processing)
  }

  async function buildExport(format: ExportFormat) {
    const pages = await collectExportPages()
    if (pages.length === 0) return null
    const name = exportBaseName(opts.getPendingNewDocName() || 'docura')
    const onProgress = (current: number, total: number) => setExporting({ format, current, total })
    const options = exportOptions()
    if (format === 'pdf') {
      const { exportPdfBlob } = await import('../../services/export.service')
      const blob = await exportPdfBlob(pages, { pageSize: options.pageSize, orientation: options.orientation, marginMm: options.marginMm, quality: options.quality }, onProgress)
      return { files: [new File([blob], `${name}.pdf`, { type: 'application/pdf' })], blobs: [blob], names: [`${name}.pdf`] }
    }
    if (format === 'zip') {
      const { exportZipBlob } = await import('../../services/export.service')
      const blob = await exportZipBlob(pages, onProgress, options.quality)
      return { files: [new File([blob], `${name}.zip`, { type: 'application/zip' })], blobs: [blob], names: [`${name}.zip`] }
    }
    const { exportPageBlob } = await import('../../services/export.service')
    const files: File[] = []
    const blobs: Blob[] = []
    const names: string[] = []
    for (let i = 0; i < pages.length; i++) {
      onProgress(i + 1, pages.length)
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
      const p = pages[i]
      const blob = await exportPageBlob(p.image, p.draft, p.processed, 'image/jpeg', options.quality)
      const filename = exportFileName(name, i, blob)
      files.push(new File([blob], filename, { type: blob.type || 'image/jpeg' }))
      blobs.push(blob)
      names.push(filename)
    }
    return { files, blobs, names }
  }

  function exportWarnings(pages: any[]) {
    const issues: string[] = []
    pages.forEach((p, i) => {
      const hasCorners = !!(p.draft?.corners ?? p.processed?.corners)
      if (!hasCorners) issues.push(`#${i + 1}: missing corners`)
    })
    return issues
  }

  async function handleExport(format: ExportFormat) {
    if (exporting()) return
    setExporting({ format, current: 0, total: 0 })
    try {
      const pages = await collectExportPages()
      if (pages.length === 0) return
      const warnings = exportWarnings(pages)
      if (warnings.length > 0) {
        const ok = typeof window !== 'undefined' ? window.confirm(`Some pages may need review before export:\n${warnings.join('\n')}\n\nContinue export?`) : true
        if (!ok) return
      }
      const name = exportBaseName(opts.getPendingNewDocName() || 'docura')
      const onProgress = (current: number, total: number) => setExporting({ format, current, total })
      const options = exportOptions()
      let out: { files: File[]; blobs: Blob[]; names: string[] } | null = null
      if (format === 'pdf') {
        const { exportPdfBlob } = await import('../../services/export.service')
        const blob = await exportPdfBlob(pages, { pageSize: options.pageSize, orientation: options.orientation, marginMm: options.marginMm, quality: options.quality }, onProgress)
        out = { files: [new File([blob], `${name}.pdf`, { type: 'application/pdf' })], blobs: [blob], names: [`${name}.pdf`] }
      } else if (format === 'zip') {
        const { exportZipBlob } = await import('../../services/export.service')
        const blob = await exportZipBlob(pages, onProgress, options.quality)
        out = { files: [new File([blob], `${name}.zip`, { type: 'application/zip' })], blobs: [blob], names: [`${name}.zip`] }
      } else {
        const { exportPageBlob } = await import('../../services/export.service')
        const files: File[] = []
        const blobs: Blob[] = []
        const names: string[] = []
        for (let i = 0; i < pages.length; i++) {
          onProgress(i + 1, pages.length)
          await new Promise<void>((resolve) => setTimeout(resolve, 0))
          const p = pages[i]
          const blob = await exportPageBlob(p.image, p.draft, p.processed, 'image/jpeg', options.quality)
          const filename = exportFileName(name, i, blob)
          files.push(new File([blob], filename, { type: blob.type || 'image/jpeg' }))
          blobs.push(blob)
          names.push(filename)
        }
        out = { files, blobs, names }
      }
      if (!out) return
      const { downloadBlob } = await import('../../services/export.service')
      for (let i = 0; i < out.blobs.length; i++) downloadBlob(out.blobs[i], out.names[i])
      setExportMenu(null)
    } catch (err) {
      opts.reportPersistError(err)
    } finally {
      setExporting(null)
    }
  }

  async function buildSinglePageExport(imageId: string) {
    const docId = opts.getTargetDocumentId()
    if (!docId) return null
    const data = await loadDocumentExportData(docId)
    if (!data) return null
    const page = assembleExportPages(data.doc, data.images, data.drafts, data.processing).find((p) => p.image.id === imageId)
    if (!page) return null
    const options = exportOptions()
    const { exportPageBlob } = await import('../../services/export.service')
    const blob = await exportPageBlob(page.image, page.draft, page.processed, 'image/jpeg', options.quality)
    const name = exportBaseName(opts.getPendingNewDocName() || 'docura')
    const idx = data.doc.pageIds.indexOf(imageId)
    const filename = exportFileName(name, idx >= 0 ? idx : 0, blob)
    return { blob, filename, file: new File([blob], filename, { type: blob.type || 'image/jpeg' }) }
  }

  async function handleShare(format: ExportFormat) {
    if (exporting()) return
    setExporting({ format, current: 0, total: 0 })
    setShareFeedback(null)
    try {
      const out = await buildExport(format)
      if (!out) return
      const nav: any = navigator
      if (nav.share) {
        const shareData = { files: out.files }
        const canShareFiles = typeof nav.canShare === 'function' ? nav.canShare(shareData) : true
        if (canShareFiles) {
          try {
            await nav.share(shareData)
            setExportMenu(null)
            return
          } catch (err: any) {
            if (err?.name === 'AbortError') return
          }
        }
      }
      const { downloadBlob } = await import('../../services/export.service')
      for (let i = 0; i < out.blobs.length; i++) downloadBlob(out.blobs[i], out.names[i])
      setShareFeedback('downloaded')
      setExportMenu(null)
    } catch (err) {
      opts.reportPersistError(err)
    } finally {
      setExporting(null)
    }
  }

  async function handleDownloadPage(imageId: string) {
    if (exporting()) return
    setExporting({ format: 'images', current: 1, total: 1 })
    try {
      const out = await buildSinglePageExport(imageId)
      if (!out) return
      const { downloadBlob } = await import('../../services/export.service')
      downloadBlob(out.blob, out.filename)
    } catch (err) {
      opts.reportPersistError(err)
    } finally {
      setExporting(null)
    }
  }

  async function handleSharePage(imageId: string) {
    if (exporting()) return
    setExporting({ format: 'images', current: 1, total: 1 })
    setShareFeedback(null)
    try {
      const out = await buildSinglePageExport(imageId)
      if (!out) return
      const nav: any = navigator
      if (nav.share) {
        const shareData = { files: [out.file] }
        const canShareFiles = typeof nav.canShare === 'function' ? nav.canShare(shareData) : true
        if (canShareFiles) {
          try {
            await nav.share(shareData)
            return
          } catch (err: any) {
            if (err?.name === 'AbortError') return
          }
        }
      }
      const { downloadBlob } = await import('../../services/export.service')
      downloadBlob(out.blob, out.filename)
      setShareFeedback('downloaded')
    } catch (err) {
      opts.reportPersistError(err)
    } finally {
      setExporting(null)
    }
  }

  return { exportMenu, setExportMenu, exporting, shareFeedback, setShareFeedback, exportOptions, setExportOptions, pendingPdfAction, setPendingPdfAction, handleExport, handleShare, handleDownloadPage, handleSharePage, collectExportPages }
}
