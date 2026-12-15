import { describe, expect, it } from 'vitest'
import { migrateLegacyMetaToDocument } from './db.helpers'

describe('migrateLegacyMetaToDocument', () => {
  it('returns null for undefined pageIds', () => {
    const result = migrateLegacyMetaToDocument(undefined, Date.now())
    expect(result).toBeNull()
  })

  it('returns null for empty array', () => {
    const result = migrateLegacyMetaToDocument([], Date.now())
    expect(result).toBeNull()
  })

  it('returns DocumentRecord with given pageIds, name like Scan YYYY-MM-DD HH:mm', () => {
    const now = Date.now()
    const id = 'doc-id-123'
    const pageIds = ['img-a', 'img-b']

    const result = migrateLegacyMetaToDocument(pageIds, now, id)

    expect(result).not.toBeNull()
    expect(result?.id).toBe(id)
    if (result) {
      expect(result.pageIds).toEqual(pageIds)
      expect(result.name).toMatch(/^Scan \d{4}-\d{2}-\d{2} \d{2}:\d{2}/)
      expect(result.createdAt).toBe(now)
      expect(result.updatedAt).toBe(now)
    }
  })
})
