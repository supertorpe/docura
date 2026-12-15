import { describe, expect, it, vi, beforeEach } from 'vitest'

const deleteDocumentAndPages = vi.fn(async () => {})
const getDocument = vi.fn()
const putDocument = vi.fn(async (_doc?: any) => {})
const removePageFromDocumentRecord = vi.fn(async () => {})
const removeDocument = vi.fn()
const upsertDocument = vi.fn()
const renameDocument = vi.fn((doc: any, name: string, now: number) => ({ ...doc, name, updatedAt: now }))
const updateDocument: any = vi.fn(async (id: string, updater: any) => {
  const doc = await getDocument(id)
  if (!doc) return undefined
  const updated = updater ? updater(doc) : undefined
  if (!updated) return doc
  await putDocument(updated)
  return updated
})

vi.mock('./db', () => ({
  deleteDocumentAndPages: (...args: any[]) => (deleteDocumentAndPages as any)(...args),
  getDocument: (...args: any[]) => (getDocument as any)(...args),
  putDocument: (...args: any[]) => (putDocument as any)(...args),
  removePageFromDocumentRecord: (...args: any[]) => (removePageFromDocumentRecord as any)(...args),
  updateDocument: (...args: any[]) => (updateDocument as any)(...args),
}))

vi.mock('../features/document/documentStore', () => ({
  documentStore: {
    removeDocument: (...args: any[]) => (removeDocument as any)(...args),
    upsertDocument: (...args: any[]) => (upsertDocument as any)(...args),
  },
}))

vi.mock('../features/document/documentModel', () => ({
  renameDocument: (...args: any[]) => (renameDocument as any)(...args),
}))

describe('document-actions safety net (existing behavior)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('reorderDocumentPage is a no-op when from === to (no write)', async () => {
    const doc = { id: 'doc-1', name: 'Doc', createdAt: 1, updatedAt: 1, pageIds: ['a', 'b'] }
    getDocument.mockResolvedValue(doc)
    const { reorderDocumentPage } = await import('./document-actions')
    const result = await reorderDocumentPage('doc-1', 0, 0)
    expect(result).toEqual(doc)
    expect(putDocument).not.toHaveBeenCalled()
  })

  it('reorderDocumentPage is a no-op for out-of-bounds index (no write)', async () => {
    const doc = { id: 'doc-1', name: 'Doc', createdAt: 1, updatedAt: 1, pageIds: ['a', 'b'] }
    getDocument.mockResolvedValue(doc)
    const { reorderDocumentPage } = await import('./document-actions')
    const result = await reorderDocumentPage('doc-1', -1, 5)
    expect(result).toEqual(doc)
    expect(putDocument).not.toHaveBeenCalled()
  })

  it('renameDocumentRecord falls back to existing name when trimmed name is empty', async () => {
    getDocument.mockResolvedValue({ id: 'doc-1', name: 'Keep Me', createdAt: 1, updatedAt: 1, pageIds: [] })
    const { renameDocumentRecord } = await import('./document-actions')
    const result = await renameDocumentRecord('doc-1', '   ')
    expect(renameDocument).toHaveBeenCalledWith(expect.objectContaining({ name: 'Keep Me' }), 'Keep Me', expect.any(Number))
    expect(putDocument).toHaveBeenCalledWith(expect.objectContaining({ name: 'Keep Me' }))
    expect(result?.name).toBe('Keep Me')
  })

  it('removePageFromDocument returns updated doc when document exists', async () => {
    const updated = { id: 'doc-1', name: 'Doc', createdAt: 1, updatedAt: 2, pageIds: ['p2'] }
    getDocument.mockResolvedValue(updated)
    const { removePageFromDocument } = await import('./document-actions')
    const result = await removePageFromDocument('doc-1', 'p1')
    expect(removePageFromDocumentRecord).toHaveBeenCalledWith('doc-1', 'p1')
    expect(result).toEqual(updated)
  })
})
