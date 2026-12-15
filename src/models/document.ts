/**
 * Document Model
 *
 * Core data structures for the document feature.
 */

export interface DocumentRecord {
	/** Unique identifier for the document */
	id: string
	/** User-facing name */
	name: string
	/** Creation timestamp (milliseconds) */
	createdAt: number
	/** Last update timestamp (milliseconds) */
	updatedAt: number
	/** IDs of pages associated with this document */
	pageIds: string[]
}

export function defaultDocumentName(date: Date): string {
	const year = date.getFullYear()
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	const hours = String(date.getHours()).padStart(2, '0')
	const minutes = String(date.getMinutes()).padStart(2, '0')

	return `Scan ${year}-${month}-${day} ${hours}:${minutes}`
}

/**
 * Removes a page from a document record.
 * Pure domain update (no persistence side effects).
 */
export function removePageFromDocument(
	doc: DocumentRecord,
	imageId: string,
	now: number,
): DocumentRecord {
	return {
		...doc,
		pageIds: doc.pageIds.filter((id) => id !== imageId),
		updatedAt: now,
	}
}

