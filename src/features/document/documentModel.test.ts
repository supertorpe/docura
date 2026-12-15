import { describe, expect, it } from 'vitest'
import {
  defaultDocumentName,
  createDocumentRecord,
  renameDocument,
  addPageToDocument,
  removePageFromDocument,
  movePageInDocument,
} from './documentModel'


describe('documentModel', () => {
  describe('defaultDocumentName', () => {
    it('should return the default document name in the format `Scan YYYY-MM-DD HH:mm`', () => {
      // Mock the current date to a specific value for testing
      const testDate = new Date('2026-12-14T10:30:00')
      const expectedName = 'Scan 2026-12-14 10:30'
      // This will fail initially as the function is not implemented
      expect(defaultDocumentName(testDate)).toBe(expectedName)
    })
  })

  describe('createDocumentRecord', () => {
    it('should create a document record with the given id, name, and timestamp', () => {
      const testId = 'doc-123'
      const testName = 'Test Document'
      const testNow = Date.now()
      const record = createDocumentRecord({ id: testId, name: testName, now: testNow })
      expect(record.id).toBe(testId)
      expect(record.name).toBe(testName)
      expect(record.createdAt).toBe(testNow)
      expect(record.updatedAt).toBe(testNow)
      expect(record.pageIds).toEqual([])
    })
  })

  describe('renameDocument', () => {
    it('should return an updated document with the new name and updated timestamp', () => {
      const testDoc = {
        id: 'doc-123',
        name: 'Old Name',
        createdAt: Date.now() - 1000,
        updatedAt: Date.now() - 1000,
        pageIds: [],
      }
      const testNow = Date.now()
      const newName = 'New Name'
      const updatedDoc = renameDocument(testDoc, newName, testNow)
      expect(updatedDoc.name).toBe(newName)
      expect(updatedDoc.updatedAt).toBe(testNow)
      expect(updatedDoc.id).toBe(testDoc.id)
      expect(updatedDoc.createdAt).toBe(testDoc.createdAt)
      expect(updatedDoc.pageIds).toEqual(testDoc.pageIds)
    })
  })

  describe('addPageToDocument', () => {
    it('should add a pageId to the document and ensure no duplicates', () => {
      const testDoc = {
        id: 'doc-123',
        name: 'Test Document',
        createdAt: Date.now() - 1000,
        updatedAt: Date.now() - 1000,
        pageIds: ['page-1'],
      }
      const testNow = Date.now()
      const imageId = 'page-2'
      const updatedDoc = addPageToDocument(testDoc, imageId, testNow)
      expect(updatedDoc.pageIds).toEqual(expect.arrayContaining(['page-1', imageId]))
      expect(updatedDoc.pageIds.length).toBe(2)
      expect(updatedDoc.updatedAt).toBe(testNow)
    })
  })

  describe('removePageFromDocument', () => {
    it('should remove a pageId from the document and update the timestamp', () => {
      const testDoc = {
        id: 'doc-123',
        name: 'Test Document',
        createdAt: Date.now() - 1000,
        updatedAt: Date.now() - 1000,
        pageIds: ['page-1', 'page-2'],
      }
      const testNow = Date.now()
      const imageId = 'page-1'
      const updatedDoc = removePageFromDocument(testDoc, imageId, testNow)
      expect(updatedDoc.pageIds).not.toContain(imageId)
      expect(updatedDoc.updatedAt).toBe(testNow)
    })
  })

  describe('movePageInDocument', () => {
    it('should move a pageId by the specified direction in the pageIds array', () => {
      const testDoc = {
        id: 'doc-123',
        name: 'Test Document',
        createdAt: Date.now() - 1000,
        updatedAt: Date.now() - 1000,
        pageIds: ['page-1', 'page-2', 'page-3'],
      }
      const testNow = Date.now()
      const imageId = 'page-2'
      const updatedDoc = movePageInDocument(testDoc, imageId, 1, testNow)
      expect(updatedDoc.pageIds).toEqual(['page-1', 'page-3', 'page-2'])
      expect(updatedDoc.updatedAt).toBe(testNow)
    })
    it('should not update the timestamp if the page is not moved', () => {
      const testDoc = {
        id: 'doc-123',
        name: 'Test Document',
        createdAt: Date.now() - 1000,
        updatedAt: Date.now() - 1000,
        pageIds: ['page-1', 'page-2'],
      }
      const testNow = Date.now()
      const imageId = 'page-1'
      const updatedDoc = movePageInDocument(testDoc, imageId, -1, testNow)
      expect(updatedDoc.updatedAt).not.toBe(testNow)
    })
  })
})