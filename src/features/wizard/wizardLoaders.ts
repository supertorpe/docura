import type { OriginalImage } from '../../models/image'
import type { PageDraft } from '../detection/types'
import { getDocument, getDraft, getStoredImage } from '../../services/db'

export async function loadWizardDocumentName(id: string): Promise<string | null> {
  const doc = await getDocument(id)
  return doc?.name ?? null
}

export async function loadEditPageData(
  docId: string,
  imageId: string,
): Promise<{ image: OriginalImage | null; draft: PageDraft | null; docName: string | null }> {
  const [image, draft, doc] = await Promise.all([getStoredImage(imageId), getDraft(imageId), getDocument(docId)])
  return { image: image ?? null, draft: draft ?? null, docName: doc?.name ?? null }
}
