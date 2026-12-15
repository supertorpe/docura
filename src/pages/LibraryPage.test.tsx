import { cleanup, render, screen } from '@solidjs/testing-library'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { mockLoadLibraryData, mockDeleteDocument, mockRenameDocumentRecord, mockOpenDocument, mockOpenNewDocument, mockHydrateDocuments, mockGetDocumentFromStore, mockRemoveDocumentFromStore, mockGetStorageInfo, mockClearDerivedImages } = vi.hoisted(() => ({
  mockLoadLibraryData: vi.fn(),
  mockDeleteDocument: vi.fn(),
  mockRenameDocumentRecord: vi.fn(),
  mockOpenDocument: vi.fn(),
  mockOpenNewDocument: vi.fn(),
  mockHydrateDocuments: vi.fn(),
  mockGetDocumentFromStore: vi.fn(),
  mockRemoveDocumentFromStore: vi.fn(),
  mockGetStorageInfo: vi.fn(),
  mockClearDerivedImages: vi.fn(),
}))

vi.mock('../services/document-actions', () => ({
  deleteDocument: (...args: unknown[]) => mockDeleteDocument(...args),
  loadLibraryData: (...args: unknown[]) => mockLoadLibraryData(...args),
  renameDocumentRecord: (...args: unknown[]) => mockRenameDocumentRecord(...args),
}))
vi.mock('../services/db', () => ({
  getStorageInfo: (...args: unknown[]) => mockGetStorageInfo(...args),
  clearDerivedImages: (...args: unknown[]) => mockClearDerivedImages(...args),
}))
vi.mock('../features/document/documentStore', () => ({
  documentStore: { hydrateDocuments: (...args: unknown[]) => mockHydrateDocuments(...args), getDocument: (...args: unknown[]) => mockGetDocumentFromStore(...args), removeDocument: (...args: unknown[]) => mockRemoveDocumentFromStore(...args) },
}))
vi.mock('../features/wizard/wizardContext', () => ({
  useWizard: () => ({ open: () => false, openDocument: mockOpenDocument, openNewDocument: mockOpenNewDocument }),
}))
vi.mock('../i18n/index', () => ({ t: (k: string) => k }))

import LibraryPage from './LibraryPage'

describe('LibraryPage (safety net)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  afterEach(() => cleanup())

  it('loads documents, hydrates store, and renders document cards', async () => {
    const docs = [{ id: 'doc-1', name: 'Doc 1', pageIds: ['p1'], createdAt: 1, updatedAt: 10 }]
    mockLoadLibraryData.mockResolvedValue({ docs, thumbs: new Map([['doc-1', 'blob:thumb1']]) })

    render(() => <LibraryPage />)

    expect(await screen.findByText('Doc 1')).toBeTruthy()
    expect(mockLoadLibraryData).toHaveBeenCalled()
    expect(mockHydrateDocuments).toHaveBeenCalledWith(docs)
  })

  it('shows load error state when documents fail to load', async () => {
    mockLoadLibraryData.mockRejectedValue(new Error('db down'))

    render(() => <LibraryPage />)

    expect(await screen.findByText('library.loadErrorTitle')).toBeTruthy()
    expect(screen.getByText('library.retry')).toBeTruthy()
  })

  it('shows empty state when there are no documents', async () => {
    mockLoadLibraryData.mockResolvedValue({ docs: [], thumbs: new Map() })

    render(() => <LibraryPage />)

    expect(await screen.findByText('library.emptyTitle')).toBeTruthy()
  })

  it('deletes a document when confirm is accepted', async () => {
    mockLoadLibraryData.mockResolvedValue({ docs: [{ id: 'doc-1', name: 'Doc 1', pageIds: ['p1'], createdAt: 1, updatedAt: 1 }], thumbs: new Map() })
    mockDeleteDocument.mockResolvedValue(undefined)
    const { container } = render(() => <LibraryPage />)

    expect(await screen.findByText('Doc 1')).toBeTruthy()
    const deleteBtn = Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes('document.delete') && !b.closest('[role="dialog"]'))
    expect(deleteBtn).toBeTruthy()
    deleteBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    // confirm dialog opens; click its confirm action (last document.delete button inside dialog)
    await vi.waitFor(() => {
      const dialog = container.querySelector('[role="dialog"]')
      expect(dialog).toBeTruthy()
    })
    const dialogBtns = Array.from(container.querySelectorAll('[role="dialog"] button'))
    const confirmBtn = dialogBtns.find(b => b.textContent?.includes('document.delete'))
    expect(confirmBtn).toBeTruthy()
    confirmBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    await vi.waitFor(() => {
      expect(mockDeleteDocument).toHaveBeenCalledWith('doc-1', ['p1'])
    })
  })
})
