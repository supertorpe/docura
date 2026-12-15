import { beforeEach, describe, expect, it } from 'vitest'
import { documentStore } from './documentStore'
import type { DocumentRecord } from '../../models/document'

describe('documentStore', () => {
  beforeEach(() => {
    documentStore.hydrateDocuments([])
    documentStore.setCurrentDocumentId(null)
  })

  describe('multi-document API', () => {
    const doc1: DocumentRecord = {
      id: 'doc-1',
      name: 'Doc 1',
      createdAt: 1000,
      updatedAt: 1000,
      pageIds: ['p1', 'p2']
    }

    const doc2: DocumentRecord = {
      id: 'doc-2',
      name: 'Doc 2',
      createdAt: 2000,
      updatedAt: 2000,
      pageIds: ['p3']
    }

    it('hydrates documents', () => {
      documentStore.hydrateDocuments([doc1, doc2])
      expect(documentStore.documents()).toHaveLength(2)
      expect(documentStore.getDocument('doc-1')).toEqual(doc1)
      expect(documentStore.getDocument('doc-2')).toEqual(doc2)
    })

    it('upserts documents', () => {
      documentStore.upsertDocument(doc1)
      expect(documentStore.getDocument('doc-1')).toEqual(doc1)

      const updatedDoc1 = { ...doc1, name: 'Updated Doc 1' }
      documentStore.upsertDocument(updatedDoc1)
      expect(documentStore.getDocument('doc-1')).toEqual(updatedDoc1)
      expect(documentStore.documents()).toHaveLength(1)
    })

    it('removes documents', () => {
      documentStore.hydrateDocuments([doc1, doc2])
      documentStore.removeDocument('doc-1')
      expect(documentStore.documents()).toHaveLength(1)
      expect(documentStore.getDocument('doc-1')).toBeUndefined()
    })

    it('manages current document ID', () => {
      expect(documentStore.currentDocumentId()).toBeNull()
      documentStore.setCurrentDocumentId('doc-1')
      expect(documentStore.currentDocumentId()).toBe('doc-1')
    })

    it('reset clears all document state (F-21 lifecycle)', () => {
      documentStore.hydrateDocuments([doc1])
      documentStore.setCurrentDocumentId('doc-1')
      documentStore.reset()
      expect(documentStore.documents()).toEqual([])
      expect(documentStore.currentDocumentId()).toBeNull()
    })
  })
})
