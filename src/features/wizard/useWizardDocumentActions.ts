import { createEffect, createResource, createSignal, onCleanup } from 'solid-js'
import { persistDraftAndImage, persistImage, persistProcessing } from '../../services/db'
import { appendPageToDocumentAndProcessing, createDocumentWithPageAndProcessing, loadDocumentPages, removePageFromDocument as removePageAction, renameDocumentRecord, reorderDocumentPage } from '../../services/document-actions'
import { defaultDocumentName } from '../document/documentModel'
import { documentStore } from '../document/documentStore'
import { processingStore } from '../processing/processingStore'
import type { OriginalImage } from '../../models/image'
import type { PageDraft } from '../detection/types'
import type { WizardContextType } from './wizardContext'

function revokePageUrls(pages: { url: string }[] | undefined): void {
  for (const p of pages ?? []) {
    if (p.url?.startsWith('blob:')) URL.revokeObjectURL(p.url)
  }
}

export function createWizardDocumentActions(opts: {
  wizard: WizardContextType
  getCurrentImage: () => OriginalImage | null
  getCurrentDraft: () => PageDraft | null
  goNext: () => void
  setCaptureMode: (mode: 'choose' | 'camera') => void
  reportPersistError: (err: unknown) => void
}) {
  const wizard = opts.wizard

  let lastDocPages: { url: string }[] | undefined
  const [docPages, { refetch: refetchDocPages }] = createResource(
    () => (wizard.open() && wizard.state().step === 3 ? wizard.targetDocumentId() : null),
    async (docId) => loadDocumentPages(docId),
  )

  createEffect(() => {
    const pages = docPages()
    if (pages !== lastDocPages) {
      if (lastDocPages) revokePageUrls(lastDocPages)
      lastDocPages = pages ?? undefined
    }
  })
  onCleanup(() => {
    if (lastDocPages) revokePageUrls(lastDocPages)
  })

  const [dragIndex, setDragIndex] = createSignal<number | null>(null)
  const [pendingRemovePage, setPendingRemovePage] = createSignal<string | null>(null)
  const [dragOverIndex, setDragOverIndex] = createSignal<number | null>(null)

  async function confirmRemovePage() {
    const imageId = pendingRemovePage()
    const docId = wizard.targetDocumentId()
    if (!imageId || !docId) return
    try {
      const updated = await removePageAction(docId, imageId)
      if (updated) {
        documentStore.upsertDocument(updated)
        wizard.setPendingNewDoc(docId, updated.name)
      } else {
        // document was removed; keep store consistent
        documentStore.removeDocument(docId)
      }
      setPendingRemovePage(null)
      refetchDocPages()
    } catch (err) {
      opts.reportPersistError(err)
    }
  }

  async function handleReorder(from: number, to: number) {
    const docId = wizard.targetDocumentId()
    if (!docId) return
    try {
      const updated = await reorderDocumentPage(docId, from, to)
      if (updated) documentStore.upsertDocument(updated)
      refetchDocPages()
    } catch (err) {
      opts.reportPersistError(err)
    }
  }

  async function handleRename(name: string) {
    wizard.setPendingNewDoc(wizard.targetDocumentId() ?? '', name)
    const id = wizard.targetDocumentId()
    if (!id) return
    try {
      const updated = await renameDocumentRecord(id, name)
      if (updated) {
        documentStore.upsertDocument(updated)
        wizard.setPendingNewDoc(id, updated.name)
      }
      refetchDocPages()
    } catch (err) {
      opts.reportPersistError(err)
    }
  }

  async function handleProcessDone(options?: { scanNext?: boolean }) {
    const img = opts.getCurrentImage()
    const draft = opts.getCurrentDraft()
    if (!img) return
    const s = wizard.state()

    try {
      if (wizard.mode() === 'edit-page') {
        if (draft) {
          await persistDraftAndImage(draft, img)
        } else {
          await persistImage(img)
        }
      }

      const processed = processingStore.getPage(img.id) ?? null

      // Persist document link and processing atomically so a processing failure
      // cannot leave a committed doc link without persisted processing.
      if (s.mode === 'new-document') {
        let docId = wizard.targetDocumentId()
        if (!docId) {
          const now = Date.now()
          const id = crypto.randomUUID()
          const name = wizard.pendingNewDocName() || defaultDocumentName(new Date(now))
          const withPage = await createDocumentWithPageAndProcessing({ id, name, imageId: img.id, now, processing: processed })
          documentStore.upsertDocument(withPage)
          wizard.setTargetDocumentId(id)
          wizard.setPendingNewDoc(id, name)
        } else {
          const updated = await appendPageToDocumentAndProcessing(docId, img.id, processed)
          if (updated) documentStore.upsertDocument(updated)
        }
      } else if (s.mode === 'add-page') {
        const docId = wizard.targetDocumentId()
        if (docId) {
          const updated = await appendPageToDocumentAndProcessing(docId, img.id, processed)
          if (updated) documentStore.upsertDocument(updated)
        } else if (processed) {
          await persistProcessing(processed)
        }
      } else if (wizard.mode() === 'edit-page') {
        // Edit mode does not change document links; persist processing if present.
        if (processed) await persistProcessing(processed)
      }

      if (options?.scanNext && wizard.mode() !== 'edit-page') {
        const docId = wizard.targetDocumentId()
        if (docId) {
          wizard.setCurrentImage(null)
          wizard.setCurrentDraft(null)
          wizard.openAddPage(docId)
          opts.setCaptureMode('choose')
          return
        }
      }

      opts.goNext()
      refetchDocPages()
    } catch (err) {
      opts.reportPersistError(err)
    }
  }

  return {
    docPages,
    docPagesLoading: () => docPages.loading,
    docPagesError: () => docPages.error,
    refetchDocPages,
    dragIndex,
    setDragIndex,
    dragOverIndex,
    setDragOverIndex,
    pendingRemovePage,
    setPendingRemovePage,
    confirmRemovePage,
    handleReorder,
    handleRename,
    handleProcessDone,
  }
}
