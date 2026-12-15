import { describe, expect, it, vi, beforeEach } from 'vitest'

const deleteDocumentAndPages = vi.fn(async () => {})
const getDocument = vi.fn()
const putDocument = vi.fn(async (_doc?: any) => {})
const removePageFromDocumentRecord = vi.fn(async () => {})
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

vi.mock('../features/document/documentModel', () => ({
  renameDocument: (...args: any[]) => (renameDocument as any)(...args),
  createDocumentRecord: vi.fn((p: any) => ({ id: p.id, name: p.name, createdAt: p.now, updatedAt: p.now, pageIds: [] })),
  addPageToDocument: vi.fn((doc: any, imageId: string, now: number) => ({ ...doc, pageIds: doc.pageIds.includes(imageId) ? doc.pageIds : [...doc.pageIds, imageId], updatedAt: now })),
}))

describe('document-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('deleteDocument removes persisted pages', async () => {
    const { deleteDocument } = await import('./document-actions')
    await deleteDocument('doc-1', ['p1', 'p2'])
    expect(deleteDocumentAndPages).toHaveBeenCalledWith('doc-1', ['p1', 'p2'])
  })

  it('removePageFromDocument persists removal and returns updated doc', async () => {
    const updated = { id: 'doc-1', name: 'Doc', createdAt: 1, updatedAt: 2, pageIds: ['p2'] }
    getDocument.mockResolvedValue(updated)
    const { removePageFromDocument } = await import('./document-actions')
    const result = await removePageFromDocument('doc-1', 'p1')
    expect(removePageFromDocumentRecord).toHaveBeenCalledWith('doc-1', 'p1')
    expect(result).toEqual(updated)
  })

  it('reorderDocumentPage moves page and persists updated order', async () => {
    getDocument.mockResolvedValue({ id: 'doc-1', name: 'Doc', createdAt: 1, updatedAt: 1, pageIds: ['a', 'b', 'c'] })
    const { reorderDocumentPage } = await import('./document-actions')
    const result = await reorderDocumentPage('doc-1', 0, 2)
    expect(updateDocument).toHaveBeenCalledWith('doc-1', expect.any(Function))
    expect(result?.pageIds).toEqual(['b', 'c', 'a'])
  })

  it('renameDocumentRecord trims name and persists update', async () => {
    getDocument.mockResolvedValue({ id: 'doc-1', name: 'Old', createdAt: 1, updatedAt: 1, pageIds: [] })
    const { renameDocumentRecord } = await import('./document-actions')
    const result = await renameDocumentRecord('doc-1', '  New Name  ')
    expect(renameDocument).toHaveBeenCalled()
    expect(updateDocument).toHaveBeenCalledWith('doc-1', expect.any(Function))
    expect(result?.name).toBe('New Name')
  })
})
