import { appendPageAndPersistProcessing as appendPageAndPersistProcessingDb, deleteDocumentAndPages, getDocument, getDraftsByIds, getImagesByIds, getProcessingByIds, listDocuments, loadDocumentsState, putDocument, putDocumentAndProcessing, removePageFromDocumentRecord, updateDocument } from './db'
import { addPageToDocument, createDocumentRecord, renameDocument } from '../features/document/documentModel'
import type { ProcessedPage } from '../models/processing'

export async function deleteDocument(docId: string, pageIds: string[]): Promise<void> {
  await deleteDocumentAndPages(docId, pageIds)
}

export async function removePageFromDocument(docId: string, imageId: string) {
  await removePageFromDocumentRecord(docId, imageId)
  const updated = await getDocument(docId)
  return updated
}

export async function reorderDocumentPage(docId: string, from: number, to: number) {
  return updateDocument(docId, (doc) => {
    if (from === to) return undefined
    if (from < 0 || to < 0 || from >= doc.pageIds.length || to >= doc.pageIds.length) return undefined
    const ids = [...doc.pageIds]
    const [moved] = ids.splice(from, 1)
    if (!moved) return undefined
    ids.splice(to, 0, moved)
    return { ...doc, pageIds: ids, updatedAt: Date.now() }
  })
}

export async function renameDocumentRecord(docId: string, name: string) {
  return updateDocument(docId, (doc) => {
    const nextName = name.trim() || doc.name
    return renameDocument(doc, nextName, Date.now())
  })
}

export async function createDocumentWithPage(params: { id: string; name: string; imageId: string; now: number }) {
  const doc = createDocumentRecord({ id: params.id, name: params.name, now: params.now })
  const withPage = addPageToDocument(doc, params.imageId, params.now)
  await putDocument(withPage)
  return withPage
}

export async function appendPageToDocument(docId: string, imageId: string) {
  let changed = false
  const result = await updateDocument(docId, (doc) => {
    if (doc.pageIds.includes(imageId)) return undefined
    changed = true
    return addPageToDocument(doc, imageId, Date.now())
  })
  if (!changed) return undefined
  return result
}

export async function createDocumentWithPageAndProcessing(params: { id: string; name: string; imageId: string; now: number; processing: ProcessedPage | null }) {
  const doc = createDocumentRecord({ id: params.id, name: params.name, now: params.now })
  const withPage = addPageToDocument(doc, params.imageId, params.now)
  await putDocumentAndProcessing(withPage, params.processing)
  return withPage
}

export async function appendPageToDocumentAndProcessing(docId: string, imageId: string, processing: ProcessedPage | null) {
  return appendPageAndPersistProcessingDb(docId, imageId, processing)
}

export async function loadLibraryData() {
  const docs = await listDocuments()
  docs.sort((a, b) => b.updatedAt - a.updatedAt)
  const firstIds = docs.map(d => d.pageIds[0]).filter((id): id is string => !!id)
  const processing = await getProcessingByIds(firstIds)
  const processedById = new Map(processing.map(p => [p.imageId, p]))
  const missingThumbIds = firstIds.filter(id => {
    const p = processedById.get(id)
    return !(p?.thumbnailBlob ?? p?.processedBlob ?? p?.previewBlob)
  })
  const images = missingThumbIds.length > 0 ? await getImagesByIds(missingThumbIds) : []
  const imageById = new Map(images.map(i => [i.id, i.objectUrl]))
  const thumbs = new Map<string, string | undefined>()
  for (const doc of docs) {
    const first = doc.pageIds[0]
    if (!first) {
      thumbs.set(doc.id, undefined)
      continue
    }
    const proc = processedById.get(first)
    const blob = proc?.thumbnailBlob ?? proc?.processedBlob ?? proc?.previewBlob
    thumbs.set(doc.id, blob ? URL.createObjectURL(blob) : imageById.get(first))
  }
  return { docs, thumbs }
}

export async function loadDocumentPages(docId: string) {
  const docs = await loadDocumentsState()
  const doc = docs.find(d => d.id === docId)
  if (!doc) return []
  const [images, processing] = await Promise.all([getImagesByIds(doc.pageIds), getProcessingByIds(doc.pageIds)])
  const byId = new Map(images.map(i => [i.id, i]))
  const processedById = new Map(processing.map(p => [p.imageId, p.processedBlob ?? p.previewBlob]))
  return doc.pageIds.map(id => {
    const image = byId.get(id)
    if (!image) return null
    const pBlob = processedById.get(id)
    return { id: image.id, name: image.name, url: pBlob ? URL.createObjectURL(pBlob) : image.objectUrl }
  }).filter(Boolean) as { id: string; name: string; url: string }[]
}

export async function loadDocumentExportData(docId: string) {
  const docs = await loadDocumentsState()
  const doc = docs.find(d => d.id === docId)
  if (!doc) return null
  const [images, drafts, processing] = await Promise.all([
    getImagesByIds(doc.pageIds),
    getDraftsByIds(doc.pageIds),
    getProcessingByIds(doc.pageIds),
  ])
  return { doc, images, drafts, processing }
}
