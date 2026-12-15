import type { DocumentRecord } from '../../models/document'
export { defaultDocumentName } from '../../models/document'

/**
 * Creates a new document record.
 *
 * @param params - Document creation parameters
 * @returns A new document record with empty pageIds array
 */
export function createDocumentRecord(params: {
	id: string
	name: string
	now: number
}): DocumentRecord {
	return {
		id: params.id,
		name: params.name,
		createdAt: params.now,
		updatedAt: params.now,
		pageIds: [],
	}
}

/**
 * Renames an existing document.
 *
 * @param doc - Original document record
 * @param name - New name
 * @param now - Current timestamp
 * @returns Updated document with new name and timestamp
 */
export function renameDocument(
	doc: DocumentRecord,
	name: string,
	now: number,
): DocumentRecord {
	return {
		...doc,
		name,
		updatedAt: now,
	}
}

/**
 * Adds a page to a document.
 *
 * Idempotent - duplicate pageIds are ignored.
 *
 * @param doc - Original document record
 * @param imageId - Page ID to add
 * @param now - Current timestamp
 * @returns Updated document with page added, timestamp updated
 */
export function addPageToDocument(
	doc: DocumentRecord,
	imageId: string,
	now: number,
): DocumentRecord {
	const exists = doc.pageIds.includes(imageId)

	return {
		...doc,
		pageIds: exists ? doc.pageIds : [...doc.pageIds, imageId],
		updatedAt: now,
	}
}

export { removePageFromDocument } from '../../models/document'

/**
 * Moves a page within a document by direction.
 *
 * Direction -1 moves earlier, +1 moves later.
 * No-op at array edges (first/last element).
 * Timestamp is only updated when a move actually occurs.
 *
 * @param doc - Original document record
 * @param imageId - Page ID to move
 * @param dir - Direction (-1 for earlier, +1 for later)
 * @param now - Current timestamp
 * @returns Updated document if moved, original document if no move
 */
export function movePageInDocument(
	doc: DocumentRecord,
	imageId: string,
	dir: -1 | 1,
	now: number,
): DocumentRecord {
	const idx = doc.pageIds.indexOf(imageId)
	if (idx === -1) return doc // Page not found, no-op

	const isFirst = idx === 0
	const isLast = idx === doc.pageIds.length - 1
	if ((dir === -1 && isFirst) || (dir === 1 && isLast)) {
		return doc // At edge, no move
	}

	const newPageIds = [...doc.pageIds]
	newPageIds.splice(idx + dir, 0, newPageIds.splice(idx, 1)[0])

	return {
		...doc,
		pageIds: newPageIds,
		updatedAt: now,
	}
}
