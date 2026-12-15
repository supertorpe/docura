import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type StoreName = 'images' | 'drafts' | 'processing' | 'meta' | 'documents'

type Req<T> = { result: T; error: Error | null; onsuccess: ((e?: unknown) => void) | null; onerror: ((e?: unknown) => void) | null }
type Tx = {
  objectStore: (name: StoreName) => {
    get: (k: unknown) => Req<unknown>
    getAll: () => Req<unknown[]>
    put: (value: unknown, key?: unknown) => Req<unknown>
    delete: (k: unknown) => Req<unknown>
    clear: () => Req<unknown>
  }
  oncomplete: (() => void) | null
  onerror: (() => void) | null
  onabort: (() => void) | null
  error: Error | null
}

function makeReq<T>(fn: () => T): Req<T> {
  const req: Req<T> = { result: undefined as T, error: null, onsuccess: null, onerror: null }
  setTimeout(() => {
    try {
      req.result = fn()
      req.onsuccess?.()
    } catch (e) {
      req.error = e as Error
      req.onerror?.()
    }
  }, 0)
  return req
}

function installFakeIndexedDb(seed: Partial<Record<StoreName, Map<IDBValidKey, unknown>>>) {
  const stores: Record<StoreName, Map<IDBValidKey, unknown>> = {
    images: seed.images ?? new Map(),
    drafts: seed.drafts ?? new Map(),
    processing: seed.processing ?? new Map(),
    meta: seed.meta ?? new Map(),
    documents: seed.documents ?? new Map(),
  }
  const close = vi.fn()
  const txLog: Array<{ mode: IDBTransactionMode; stores: StoreName[] }> = []

  const db = {
    close,
    objectStoreNames: { contains: () => true },
    transaction: (names: StoreName[] | StoreName, mode: IDBTransactionMode) => {
      const list = (Array.isArray(names) ? names : [names]) as StoreName[]
      txLog.push({ mode, stores: list })
      const tx: Tx = {
        objectStore: (name: StoreName) => ({
          get: (k: unknown) => makeReq(() => stores[name].get(k as IDBValidKey)),
          getAll: () => makeReq(() => Array.from(stores[name].values())),
          put: (value: unknown, key?: unknown) => makeReq(() => {
            const id = (key ?? (value as any)?.id ?? (value as any)?.imageId) as IDBValidKey
            stores[name].set(id, value)
            return id
          }),
          delete: (k: unknown) => makeReq(() => { stores[name].delete(k as IDBValidKey); return undefined }),
          clear: () => makeReq(() => { stores[name].clear(); return undefined }),
        }),
        oncomplete: null,
        onerror: null,
        onabort: null,
        error: null,
      }
      setTimeout(() => { tx.oncomplete?.() }, 5)
      return tx
    },
    createObjectStore: () => ({ createIndex: vi.fn() }),
  }

  const open = vi.fn(() => {
    const req: any = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, transaction: null }
    setTimeout(() => { req.onsuccess?.() }, 0)
    return req
  })
  vi.stubGlobal('indexedDB', { open })
  return { stores, close, txLog }
}

describe('db mutations (safety net)', () => {
  beforeEach(() => { vi.resetModules() })
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('removePageFromDocumentRecord removes page from doc and deletes page resources', async () => {
    const doc = { id: 'doc-1', name: 'Doc', pageIds: ['p1', 'p2'], createdAt: 1, updatedAt: 1 }
    const { stores } = installFakeIndexedDb({
      documents: new Map([['doc-1', doc]]),
      images: new Map([['p1', { id: 'p1' }], ['p2', { id: 'p2' }]]),
      drafts: new Map([['p1', { imageId: 'p1' }], ['p2', { imageId: 'p2' }]]),
      processing: new Map([['p1', { imageId: 'p1' }], ['p2', { imageId: 'p2' }]]),
    })
    const { removePageFromDocumentRecord, getDocument } = await import('./db')
    await removePageFromDocumentRecord('doc-1', 'p1')

    const updated = await getDocument('doc-1')
    expect(updated?.pageIds).toEqual(['p2'])
    expect(stores.images.has('p1')).toBe(false)
    expect(stores.drafts.has('p1')).toBe(false)
    expect(stores.processing.has('p1')).toBe(false)
    // other page untouched
    expect(stores.images.has('p2')).toBe(true)
  })

  it('deleteDocumentAndPages deletes document and all its page resources', async () => {
    const { stores } = installFakeIndexedDb({
      documents: new Map([['doc-1', { id: 'doc-1', pageIds: ['p1', 'p2'] }]]),
      images: new Map([['p1', { id: 'p1' }], ['p2', { id: 'p2' }]]),
      drafts: new Map([['p1', { imageId: 'p1' }], ['p2', { imageId: 'p2' }]]),
      processing: new Map([['p1', { imageId: 'p1' }], ['p2', { imageId: 'p2' }]]),
    })
    const { deleteDocumentAndPages } = await import('./db')
    await deleteDocumentAndPages('doc-1', ['p1', 'p2'])

    expect(stores.documents.has('doc-1')).toBe(false)
    expect(stores.images.has('p1')).toBe(false)
    expect(stores.images.has('p2')).toBe(false)
    expect(stores.drafts.has('p1')).toBe(false)
  })

  it('getStoredImage returns image record with objectUrl (existing behavior)', async () => {
    const blob = new Blob(['x'], { type: 'image/jpeg' })
    installFakeIndexedDb({ images: new Map([['p1', { id: 'p1', blob, mimeType: 'image/jpeg', width: 10, height: 20, name: 'a.jpg', source: 'camera', createdAt: 1 }]]) })
    const urlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:img1')
    const { getStoredImage } = await import('./db')
    const img = await getStoredImage('p1')
    expect(img?.id).toBe('p1')
    expect(img?.objectUrl).toBe('blob:img1')
    expect(img?.width).toBe(10)
    expect(urlSpy).toHaveBeenCalled()
  })

  it('getDraft returns stored draft (existing behavior)', async () => {
    installFakeIndexedDb({ drafts: new Map([['p1', { imageId: 'p1', corners: { tl:{x:0,y:0},tr:{x:1,y:0},br:{x:1,y:1},bl:{x:0,y:1} } }]]) })
    const { getDraft } = await import('./db')
    const draft = await getDraft('p1')
    expect(draft?.imageId).toBe('p1')
  })

  it('putDocument persists record (safety net for F-07 boundary refactor)', async () => {
    const { stores } = installFakeIndexedDb({})
    const { putDocument, getDocument } = await import('./db')
    await putDocument({ id: 'doc-1', name: 'Doc', pageIds: ['p1'], createdAt: 1, updatedAt: 1 })
    const got = await getDocument('doc-1')
    expect(got?.id).toBe('doc-1')
    expect(got?.name).toBe('Doc')
    expect(got?.pageIds).toEqual(['p1'])
    expect(stores.documents.has('doc-1')).toBe(true)
  })

  it('loads only requested page records by ids (F-18)', async () => {
    const blob = new Blob(['x'], { type: 'image/jpeg' })
    installFakeIndexedDb({
      images: new Map([
        ['p1', { id: 'p1', blob, mimeType: 'image/jpeg', width: 1, height: 2, name: 'a.jpg', source: 'import', createdAt: 1 }],
        ['p2', { id: 'p2', blob, mimeType: 'image/jpeg', width: 3, height: 4, name: 'b.jpg', source: 'import', createdAt: 2 }],
      ]),
      drafts: new Map([['p1', { imageId: 'p1', corners: { tl:{x:0,y:0},tr:{x:1,y:0},br:{x:1,y:1},bl:{x:0,y:1} } }]]),
      processing: new Map([['p2', { imageId: 'p2', settings: { filter: 'grayscale', rotation: 0 } }]]),
    })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:img')
    const { getImagesByIds, getDraftsByIds, getProcessingByIds } = await import('./db')
    const images = await getImagesByIds(['p2'])
    expect(images.map(i => i.id)).toEqual(['p2'])
    expect(images[0].objectUrl).toBe('blob:img')
    const drafts = await getDraftsByIds(['p1', 'p2'])
    expect(drafts.map(d => d.imageId)).toEqual(['p1'])
    const processing = await getProcessingByIds(['p1', 'p2'])
    expect(processing.map(p => p.imageId)).toEqual(['p2'])
  })
})
