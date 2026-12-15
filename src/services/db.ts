import type { OriginalImage } from '../models/image'
import type { PageDraft } from '../models/detection'
import type { ProcessedPage } from '../models/processing'
import type { DocumentRecord } from '../models/document'
import { removePageFromDocument } from '../models/document'
import { migrateLegacyMetaToDocument } from './db.helpers'

type StoredImage = {
  id: string
  blob: Blob
  mimeType: string
  width: number
  height: number
  name: string
  source: 'camera' | 'import'
  createdAt: number
}

const DB_NAME = 'docura-db'
const DB_VERSION = 2

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = (event) => {
      const db = req.result
      const tx = req.transaction
      if (!db.objectStoreNames.contains('images')) db.createObjectStore('images', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts', { keyPath: 'imageId' })
      if (!db.objectStoreNames.contains('processing')) db.createObjectStore('processing', { keyPath: 'imageId' })
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta')

      const oldVersion = (event as IDBVersionChangeEvent).oldVersion ?? 0
      if (oldVersion < 2) {
        if (!db.objectStoreNames.contains('documents')) {
          db.createObjectStore('documents', { keyPath: 'id' })
        }
        if (tx && db.objectStoreNames.contains('meta') && db.objectStoreNames.contains('documents')) {
          const metaStore = tx.objectStore('meta')
          const metaRequest = metaStore.get('document') as IDBRequest<{ pageIds: string[] } | undefined>
          metaRequest.onsuccess = () => {
            const meta = metaRequest.result
            if (meta?.pageIds && meta.pageIds.length > 0) {
              const migratedDoc = migrateLegacyMetaToDocument(meta.pageIds, Date.now(), crypto.randomUUID())
              if (migratedDoc) {
                tx.objectStore('documents').put(migratedDoc)
              }
            }
          }
        }
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'))
  })
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'))
  })
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  })
}


async function putOne(storeName: string, value: unknown, key?: IDBValidKey): Promise<void> {
  const db = await openDb()
  try {
    const tx = db.transaction(storeName, 'readwrite')
    const store = tx.objectStore(storeName)
    if (key === undefined) store.put(value)
    else store.put(value, key)
    await txDone(tx)
  } finally {
    db.close()
  }
}

async function deleteOne(storeName: string, key: IDBValidKey): Promise<void> {
  const db = await openDb()
  try {
    const tx = db.transaction(storeName, 'readwrite')
    tx.objectStore(storeName).delete(key)
    await txDone(tx)
  } finally {
    db.close()
  }
}

async function clearStores(names: string[]): Promise<void> {
  const db = await openDb()
  try {
    const tx = db.transaction(names, 'readwrite')
    for (const name of names) tx.objectStore(name).clear()
    await txDone(tx)
  } finally {
    db.close()
  }
}


export async function persistImage(image: OriginalImage): Promise<void> {
  const { objectUrl: _u, ...rest } = image
  await putOne('images', rest)
}

export async function deletePersistedImage(imageId: string): Promise<void> {
  const db = await openDb()
  try {
    const tx = db.transaction(['images', 'drafts', 'processing'], 'readwrite')
    tx.objectStore('images').delete(imageId)
    tx.objectStore('drafts').delete(imageId)
    tx.objectStore('processing').delete(imageId)
    await txDone(tx)
  } finally {
    db.close()
  }
}

export async function getDraft(imageId: string): Promise<PageDraft | undefined> {
  const db = await openDb()
  try {
    const tx = db.transaction('drafts', 'readonly')
    const result = await reqToPromise(tx.objectStore('drafts').get(imageId) as IDBRequest<PageDraft | undefined>)
    await txDone(tx)
    return result
  } finally {
    db.close()
  }
}

function toOriginalImage(stored: StoredImage): OriginalImage {
  return { ...stored, objectUrl: URL.createObjectURL(stored.blob) }
}

export async function getStoredImage(imageId: string): Promise<OriginalImage | undefined> {
  const db = await openDb()
  try {
    const tx = db.transaction('images', 'readonly')
    const result = await reqToPromise(tx.objectStore('images').get(imageId) as IDBRequest<StoredImage | undefined>)
    await txDone(tx)
    if (!result) return undefined
    return toOriginalImage(result)
  } finally {
    db.close()
  }
}

export async function persistDraft(draft: PageDraft): Promise<void> {
  await putOne('drafts', draft)
}

export async function persistProcessing(page: ProcessedPage): Promise<void> {
  await putOne('processing', page)
}

export async function persistDraftAndImage(draft: PageDraft, image: OriginalImage): Promise<void> {
  const { objectUrl: _u, ...rest } = image
  const db = await openDb()
  try {
    const tx = db.transaction(['drafts', 'images'], 'readwrite')
    tx.objectStore('drafts').put(draft)
    tx.objectStore('images').put(rest)
    await txDone(tx)
  } finally {
    db.close()
  }
}

export async function putDocumentAndProcessing(doc: DocumentRecord, processing: ProcessedPage | null): Promise<void> {
  const db = await openDb()
  try {
    const stores = processing ? ['documents', 'processing'] : ['documents']
    const tx = db.transaction(stores, 'readwrite')
    tx.objectStore('documents').put(doc)
    if (processing) tx.objectStore('processing').put(processing)
    await txDone(tx)
  } finally {
    db.close()
  }
}

export async function appendPageAndPersistProcessing(
  docId: string,
  imageId: string,
  processing: ProcessedPage | null,
): Promise<DocumentRecord | undefined> {
  const db = await openDb()
  try {
    const stores = processing ? ['documents', 'processing'] : ['documents']
    const tx = db.transaction(stores, 'readwrite')
    const docStore = tx.objectStore('documents')
    const existing = await reqToPromise(docStore.get(docId) as IDBRequest<DocumentRecord | undefined>)
    if (!existing) {
      // No document to link to; still persist processing if provided.
      if (processing) tx.objectStore('processing').put(processing)
      await txDone(tx)
      return undefined
    }
    let changed = false
    let updated: DocumentRecord = existing
    if (!existing.pageIds.includes(imageId)) {
      updated = { ...existing, pageIds: [...existing.pageIds, imageId], updatedAt: Date.now() }
      docStore.put(updated)
      changed = true
    }
    if (processing) tx.objectStore('processing').put(processing)
    await txDone(tx)
    return changed ? updated : undefined
  } finally {
    db.close()
  }
}


export async function getImagesByIds(ids: string[]): Promise<OriginalImage[]> {
  if (ids.length === 0) return []
  const db = await openDb()
  try {
    const tx = db.transaction('images', 'readonly')
    const store = tx.objectStore('images')
    const results = await Promise.all(ids.map((id) => reqToPromise(store.get(id) as IDBRequest<StoredImage | undefined>)))
    await txDone(tx)
    return results.filter((r): r is StoredImage => !!r).map(toOriginalImage)
  } finally {
    db.close()
  }
}

export async function getDraftsByIds(ids: string[]): Promise<PageDraft[]> {
  if (ids.length === 0) return []
  const db = await openDb()
  try {
    const tx = db.transaction('drafts', 'readonly')
    const store = tx.objectStore('drafts')
    const results = await Promise.all(ids.map((id) => reqToPromise(store.get(id) as IDBRequest<PageDraft | undefined>)))
    await txDone(tx)
    return results.filter((r): r is PageDraft => !!r)
  } finally {
    db.close()
  }
}

export async function getProcessingByIds(ids: string[]): Promise<ProcessedPage[]> {
  if (ids.length === 0) return []
  const db = await openDb()
  try {
    const tx = db.transaction('processing', 'readonly')
    const store = tx.objectStore('processing')
    const results = await Promise.all(ids.map((id) => reqToPromise(store.get(id) as IDBRequest<ProcessedPage | undefined>)))
    await txDone(tx)
    return results.filter((r): r is ProcessedPage => !!r)
  } finally {
    db.close()
  }
}

export async function loadDocumentsState(): Promise<DocumentRecord[]> {
  const db = await openDb()
  try {
    const tx = db.transaction('documents', 'readonly')
    const store = tx.objectStore('documents')
    const result = await reqToPromise(store.getAll() as IDBRequest<DocumentRecord[]>)
    await txDone(tx)
    return result
  } finally {
    db.close()
  }
}

export async function getStorageInfo(): Promise<{ documents: number; pages: number; approxBytes: number; derivedBytes: number }> {
  const db = await openDb()
  try {
    const tx = db.transaction(['documents', 'images', 'processing'], 'readonly')
    const docs = await reqToPromise(tx.objectStore('documents').getAll() as IDBRequest<DocumentRecord[]>)
    const images = await reqToPromise(tx.objectStore('images').getAll() as IDBRequest<StoredImage[]>)
    const processing = await reqToPromise(tx.objectStore('processing').getAll() as IDBRequest<ProcessedPage[]>)
    await txDone(tx)
    let approxBytes = 0
    let derivedBytes = 0
    for (const img of images) approxBytes += img.blob?.size ?? 0
    for (const p of processing) {
      approxBytes += p.processedBlob?.size ?? 0
      approxBytes += p.thumbnailBlob?.size ?? 0
      approxBytes += p.previewBlob?.size ?? 0
      derivedBytes += p.thumbnailBlob?.size ?? 0
      derivedBytes += p.previewBlob?.size ?? 0
    }
    return { documents: docs.length, pages: images.length, approxBytes, derivedBytes }
  } finally {
    db.close()
  }
}

export async function clearDerivedImages(): Promise<number> {
  const db = await openDb()
  try {
    const tx = db.transaction('processing', 'readwrite')
    const store = tx.objectStore('processing')
    const items = await reqToPromise(store.getAll() as IDBRequest<ProcessedPage[]>)
    let cleared = 0
    for (const item of items) {
      if (!item.thumbnailBlob && !item.previewBlob) continue
      store.put({
        ...item,
        thumbnailBlob: undefined,
        previewBlob: undefined,
      })
      cleared++
    }
    await txDone(tx)
    return cleared
  } finally {
    db.close()
  }
}

export async function getAllBackupData(): Promise<{ documents: DocumentRecord[]; images: StoredImage[]; drafts: PageDraft[]; processing: ProcessedPage[] }> {
  const db = await openDb()
  try {
    const tx = db.transaction(['documents', 'images', 'drafts', 'processing'], 'readonly')
    const [documents, images, drafts, processing] = await Promise.all([
      reqToPromise(tx.objectStore('documents').getAll() as IDBRequest<DocumentRecord[]>),
      reqToPromise(tx.objectStore('images').getAll() as IDBRequest<StoredImage[]>),
      reqToPromise(tx.objectStore('drafts').getAll() as IDBRequest<PageDraft[]>),
      reqToPromise(tx.objectStore('processing').getAll() as IDBRequest<ProcessedPage[]>),
    ])
    await txDone(tx)
    return { documents, images, drafts, processing }
  } finally {
    db.close()
  }
}

export async function restoreBackupData(data: { documents: DocumentRecord[]; images: StoredImage[]; drafts: PageDraft[]; processing: ProcessedPage[] }, mode: 'merge' | 'replace'): Promise<void> {
  const db = await openDb()
  try {
    const tx = db.transaction(['documents', 'images', 'drafts', 'processing'], 'readwrite')
    const docs = tx.objectStore('documents')
    const imgs = tx.objectStore('images')
    const dr = tx.objectStore('drafts')
    const pr = tx.objectStore('processing')
    if (mode === 'replace') {
      docs.clear(); imgs.clear(); dr.clear(); pr.clear()
    }
    for (const item of data.documents) docs.put(item)
    for (const item of data.images) imgs.put(item)
    for (const item of data.drafts) dr.put(item)
    for (const item of data.processing) pr.put(item)
    await txDone(tx)
  } finally {
    db.close()
  }
}


export async function listDocuments(): Promise<DocumentRecord[]> {
  return loadDocumentsState()
}

export async function getDocument(id: string): Promise<DocumentRecord | undefined> {
  const db = await openDb()
  try {
    const tx = db.transaction('documents', 'readonly')
    const store = tx.objectStore('documents')
    const result = await reqToPromise(store.get(id) as IDBRequest<DocumentRecord | undefined>)
    await txDone(tx)
    return result
  } finally {
    db.close()
  }
}

export async function putDocument(record: DocumentRecord): Promise<void> {
  await putOne('documents', record)
}

export async function updateDocument(
  docId: string,
  updater: (doc: DocumentRecord) => DocumentRecord | undefined,
): Promise<DocumentRecord | undefined> {
  const db = await openDb()
  try {
    const tx = db.transaction('documents', 'readwrite')
    const store = tx.objectStore('documents')
    const existing = await reqToPromise(store.get(docId) as IDBRequest<DocumentRecord | undefined>)
    if (!existing) {
      await txDone(tx)
      return undefined
    }
    const updated = updater(existing)
    if (!updated || updated === existing) {
      await txDone(tx)
      return existing
    }
    store.put(updated)
    await txDone(tx)
    return updated
  } finally {
    db.close()
  }
}

export async function deleteDocumentAndPages(
  docId: string,
  pageIds: string[],
): Promise<void> {
  if (pageIds.length === 0) {
    // Just delete the document if no pages
    await deleteOne('documents', docId)
    return
  }

  const db = await openDb()
  try {
    const tx = db.transaction(['images', 'drafts', 'processing', 'documents'], 'readwrite')

    // Delete page resources for each page
    for (const pageId of pageIds) {
      tx.objectStore('images').delete(pageId)
      tx.objectStore('drafts').delete(pageId)
      tx.objectStore('processing').delete(pageId)
    }

    // Delete the document
    tx.objectStore('documents').delete(docId)

    await txDone(tx)
  } finally {
    db.close()
  }
}

export async function removePageFromDocumentRecord(docId: string, imageId: string): Promise<void> {
  const db = await openDb()
  try {
    const tx = db.transaction(['documents', 'images', 'drafts', 'processing'], 'readwrite')
    const doc = await reqToPromise(tx.objectStore('documents').get(docId) as IDBRequest<DocumentRecord | undefined>)
    if (!doc) {
      await txDone(tx)
      return
    }
    const updatedDoc = removePageFromDocument(doc, imageId, Date.now())
    tx.objectStore('documents').put(updatedDoc)
    tx.objectStore('images').delete(imageId)
    tx.objectStore('drafts').delete(imageId)
    tx.objectStore('processing').delete(imageId)
    await txDone(tx)
  } finally {
    db.close()
  }
}

export async function clearPersistedState(): Promise<void> {
  await clearStores(['images', 'drafts', 'processing', 'meta', 'documents'])
}
