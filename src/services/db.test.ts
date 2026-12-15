import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Req<T> = { result: T; error: Error | null; onsuccess: ((e?: unknown) => void) | null; onerror: ((e?: unknown) => void) | null }
type Tx = {
  objectStore: (name: string) => { get: (k: unknown) => Req<unknown>; getAll: () => Req<unknown[]>; put: (...args: unknown[]) => Req<unknown>; delete: (k: unknown) => Req<unknown>; clear: () => Req<unknown> }
  oncomplete: (() => void) | null
  onerror: (() => void) | null
  onabort: (() => void) | null
  error: Error | null
}

function makeReq<T>(opts: { succeed?: T; fail?: Error }): Req<T> {
  const req: Req<T> = { result: undefined as T, error: null, onsuccess: null, onerror: null }
  setTimeout(() => {
    if (opts.fail) {
      req.error = opts.fail
      req.onerror?.()
    } else {
      req.result = opts.succeed as T
      req.onsuccess?.()
    }
  }, 0)
  return req
}

function makeTx(opts: { reqFail?: Error; txFail?: Error; getResult?: unknown; getAllResult?: unknown[] }): Tx {
  const store = {
    get: (_k: unknown) => makeReq({ fail: opts.reqFail, succeed: opts.getResult }),
    getAll: () => makeReq<unknown[]>({ fail: opts.reqFail, succeed: (opts.getAllResult ?? []) as unknown[] }),
    put: () => makeReq({ fail: opts.reqFail, succeed: undefined }),
    delete: () => makeReq({ fail: opts.reqFail, succeed: undefined }),
    clear: () => makeReq({ fail: opts.reqFail, succeed: undefined }),
  }
  const tx: Tx = { objectStore: () => store, oncomplete: null, onerror: null, onabort: null, error: null }
  setTimeout(() => {
    if (opts.txFail) {
      tx.error = opts.txFail
      tx.onerror?.()
    } else if (!opts.reqFail) {
      tx.oncomplete?.()
    }
  }, 10)
  return tx
}

function installFakeIndexedDb(opts: { reqFail?: Error; txFail?: Error; getResult?: unknown; getAllResult?: unknown[] }) {
  const close = vi.fn()
  const db = {
    close,
    objectStoreNames: { contains: () => true },
    transaction: () => makeTx(opts),
    createObjectStore: () => ({ createIndex: vi.fn() }),
  }
  const open = vi.fn(() => {
    const req: any = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, transaction: null }
    setTimeout(() => { req.onsuccess?.() }, 0)
    return req
  })
  vi.stubGlobal('indexedDB', { open })
  return { close, open }
}

describe('db safety net (existing behavior)', () => {
  beforeEach(() => {
    vi.resetModules()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('loadDocumentsState returns records and closes db on success', async () => {
    const rows = [{ id: 'd1', name: 'Doc', pageIds: ['p1'], createdAt: 1, updatedAt: 2 }]
    const { close } = installFakeIndexedDb({ getAllResult: rows })
    const { loadDocumentsState } = await import('./db')
    await expect(loadDocumentsState()).resolves.toEqual(rows)
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('getDocument returns record and closes db on success', async () => {
    const row = { id: 'd1', name: 'Doc', pageIds: [], createdAt: 1, updatedAt: 2 }
    const { close } = installFakeIndexedDb({ getResult: row })
    const { getDocument } = await import('./db')
    await expect(getDocument('d1')).resolves.toEqual(row)
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('clearPersistedState completes and closes db on success', async () => {
    const { close } = installFakeIndexedDb({})
    const { clearPersistedState } = await import('./db')
    await expect(clearPersistedState()).resolves.toBeUndefined()
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('getDocument propagates request errors (existing behavior)', async () => {
    installFakeIndexedDb({ reqFail: new Error('read failed') })
    const { getDocument } = await import('./db')
    await expect(getDocument('doc-1')).rejects.toThrow('read failed')
  })

  it('clearPersistedState propagates transaction errors (existing behavior)', async () => {
    installFakeIndexedDb({ txFail: new Error('tx failed') })
    const { clearPersistedState } = await import('./db')
    await expect(clearPersistedState()).rejects.toThrow('tx failed')
  })

  it('closes db when a read request fails (F-15)', async () => {
    const { close } = installFakeIndexedDb({ reqFail: new Error('read failed') })
    const { getDocument } = await import('./db')
    await expect(getDocument('doc-1')).rejects.toThrow('read failed')
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('closes db when a transaction fails (F-15)', async () => {
    const { close } = installFakeIndexedDb({ txFail: new Error('tx failed') })
    const { clearPersistedState } = await import('./db')
    await expect(clearPersistedState()).rejects.toThrow('tx failed')
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('clearPersistedState clears documents as well as page stores', async () => {
    const cleared: string[] = []
    const close = vi.fn()
    const makeReqLocal = <T,>(opts: { succeed?: T; fail?: Error }) => {
      const req: any = { result: undefined, error: null, onsuccess: null, onerror: null }
      setTimeout(() => {
        if (opts.fail) { req.error = opts.fail; req.onerror?.() }
        else { req.result = opts.succeed; req.onsuccess?.() }
      }, 0)
      return req
    }
    const tx: any = {
      objectStore: (name: string) => ({
        get: () => makeReqLocal({ succeed: undefined }),
        getAll: () => makeReqLocal({ succeed: [] }),
        put: () => makeReqLocal({ succeed: undefined }),
        delete: () => makeReqLocal({ succeed: undefined }),
        clear: () => { cleared.push(name); return makeReqLocal({ succeed: undefined }) },
      }),
      oncomplete: null, onerror: null, onabort: null, error: null,
    }
    setTimeout(() => { tx.oncomplete?.() }, 10)
    const db = { close, objectStoreNames: { contains: () => true }, transaction: () => tx, createObjectStore: () => ({}) }
    vi.stubGlobal('indexedDB', { open: vi.fn(() => { const req: any = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, transaction: null }; setTimeout(() => req.onsuccess?.(), 0); return req }) })
    const { clearPersistedState } = await import('./db')
    await clearPersistedState()
    expect(cleared).toEqual(expect.arrayContaining(['images', 'drafts', 'processing', 'meta', 'documents']))
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('clearPersistedState clears the existing image/draft/processing/meta stores (safety net)', async () => {
    const cleared: string[] = []
    const close = vi.fn()
    const makeReqLocal = <T,>(opts: { succeed?: T; fail?: Error }) => {
      const req: any = { result: undefined, error: null, onsuccess: null, onerror: null }
      setTimeout(() => {
        if (opts.fail) { req.error = opts.fail; req.onerror?.() }
        else { req.result = opts.succeed; req.onsuccess?.() }
      }, 0)
      return req
    }
    const tx: any = {
      objectStore: (name: string) => ({
        get: () => makeReqLocal({ succeed: undefined }),
        getAll: () => makeReqLocal({ succeed: [] }),
        put: () => makeReqLocal({ succeed: undefined }),
        delete: () => makeReqLocal({ succeed: undefined }),
        clear: () => { cleared.push(name); return makeReqLocal({ succeed: undefined }) },
      }),
      oncomplete: null, onerror: null, onabort: null, error: null,
    }
    setTimeout(() => { tx.oncomplete?.() }, 10)
    const db = { close, objectStoreNames: { contains: () => true }, transaction: () => tx, createObjectStore: () => ({}) }
    vi.stubGlobal('indexedDB', { open: vi.fn(() => { const req: any = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, transaction: null }; setTimeout(() => req.onsuccess?.(), 0); return req }) })
    const { clearPersistedState } = await import('./db')
    await clearPersistedState()
    expect(cleared).toEqual(expect.arrayContaining(['images', 'drafts', 'processing', 'meta']))
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('deletePersistedImage deletes image, draft, and processing records (safety net)', async () => {
    const deleted: Array<{ store: string; key: unknown }> = []
    const close = vi.fn()
    const makeReqLocal = <T,>(opts: { succeed?: T; fail?: Error }) => {
      const req: any = { result: undefined, error: null, onsuccess: null, onerror: null }
      setTimeout(() => {
        if (opts.fail) { req.error = opts.fail; req.onerror?.() }
        else { req.result = opts.succeed; req.onsuccess?.() }
      }, 0)
      return req
    }
    const makeTxLocal = () => {
      const tx: any = {
        objectStore: (name: string) => ({
          get: () => makeReqLocal({ succeed: undefined }),
          getAll: () => makeReqLocal({ succeed: [] }),
          put: () => makeReqLocal({ succeed: undefined }),
          delete: (key: unknown) => { deleted.push({ store: name, key }); return makeReqLocal({ succeed: undefined }) },
          clear: () => makeReqLocal({ succeed: undefined }),
        }),
        oncomplete: null, onerror: null, onabort: null, error: null,
      }
      setTimeout(() => { tx.oncomplete?.() }, 10)
      return tx
    }
    const db = { close, objectStoreNames: { contains: () => true }, transaction: () => makeTxLocal(), createObjectStore: () => ({}) }
    vi.stubGlobal('indexedDB', { open: vi.fn(() => { const req: any = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, transaction: null }; setTimeout(() => req.onsuccess?.(), 0); return req }) })
    const { deletePersistedImage } = await import('./db')
    await deletePersistedImage('img-1')
    expect(deleted).toEqual(expect.arrayContaining([
      { store: 'images', key: 'img-1' },
      { store: 'drafts', key: 'img-1' },
      { store: 'processing', key: 'img-1' },
    ]))
    expect(close).toHaveBeenCalled()
  })
})
