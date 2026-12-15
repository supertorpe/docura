import { createSignal } from 'solid-js'
import type { DocumentRecord } from '../../models/document'

const [documents, setDocuments] = createSignal<DocumentRecord[]>([])
const [currentDocumentId, setCurrentDocumentId] = createSignal<string | null>(null)

function getDocument(id: string): DocumentRecord | undefined {
  return documents().find((d) => d.id === id)
}

function upsertDocument(record: DocumentRecord): void {
  setDocuments((prev) => {
    const index = prev.findIndex((d) => d.id === record.id)
    if (index === -1) {
      return [...prev, record]
    }
    const next = [...prev]
    next[index] = record
    return next
  })
}

function removeDocument(id: string): void {
  setDocuments((prev) => prev.filter((d) => d.id !== id))
  if (currentDocumentId() === id) {
    setCurrentDocumentId(null)
  }
}

function hydrateDocuments(records: DocumentRecord[]): void {
  setDocuments(records)
}

function reset(): void {
  setDocuments([])
  setCurrentDocumentId(null)
}

export const documentStore = {
  documents,
  currentDocumentId,
  setCurrentDocumentId,
  getDocument,
  upsertDocument,
  removeDocument,
  hydrateDocuments,
  reset,
}
