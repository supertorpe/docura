import type { DocumentRecord } from '../models/document'
import { defaultDocumentName } from '../models/document'

export function migrateLegacyMetaToDocument(
  metaPageIds: string[] | undefined,
  now: number,
  id: string = crypto.randomUUID(),
): DocumentRecord | null {
  if (!metaPageIds || metaPageIds.length === 0) return null

  return {
    id,
    pageIds: [...metaPageIds],
    name: defaultDocumentName(new Date(now)),
    createdAt: now,
    updatedAt: now,
  }
}
