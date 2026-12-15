import { ZipBuilder, readZip } from './zip'
import { getAllBackupData, restoreBackupData } from './db'
import type { DocumentRecord } from '../models/document'
import type { PageDraft } from '../models/detection'
import type { ProcessedPage } from '../models/processing'

type StoredImageMeta = {
  id: string
  mimeType: string
  width: number
  height: number
  name: string
  source: 'camera' | 'import'
  createdAt: number
}

type BackupManifest = {
  version: 1
  app: 'docura'
  exportedAt: string
  counts: { documents: number; images: number; drafts: number; processing: number }
}

export type BackupPreview = {
  manifest: BackupManifest
}

function asUint8(blob: Blob): Promise<Uint8Array> {
  return blob.arrayBuffer().then((b) => new Uint8Array(b))
}

function jsonBytes(value: unknown): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(value))
}

function parseJson<T>(bytes: Uint8Array, name: string): T {
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as T
  } catch {
    throw new Error(`Invalid backup file: ${name}`)
  }
}

export async function createBackupBlob(): Promise<Blob> {
  const data = await getAllBackupData()
  const zip = new ZipBuilder()
  const manifest: BackupManifest = {
    version: 1,
    app: 'docura',
    exportedAt: new Date().toISOString(),
    counts: { documents: data.documents.length, images: data.images.length, drafts: data.drafts.length, processing: data.processing.length },
  }
  zip.addFile('manifest.json', jsonBytes(manifest))
  zip.addFile('documents.json', jsonBytes(data.documents))
  zip.addFile('drafts.json', jsonBytes(data.drafts))
  const imageMetas: StoredImageMeta[] = []
  for (const img of data.images) {
    imageMetas.push({ id: img.id, mimeType: img.mimeType, width: img.width, height: img.height, name: img.name, source: img.source, createdAt: img.createdAt })
    zip.addFile(`image-blobs/${img.id}`, await asUint8(img.blob))
  }
  zip.addFile('images.json', jsonBytes(imageMetas))

  const processingMetas: Array<Omit<ProcessedPage, 'processedBlob' | 'thumbnailBlob' | 'previewBlob'>> = []
  for (const p of data.processing) {
    processingMetas.push({ imageId: p.imageId, corners: p.corners, sourceWidth: p.sourceWidth, sourceHeight: p.sourceHeight, settings: p.settings })
    if (p.processedBlob) zip.addFile(`processing-blobs/${p.imageId}/processed.bin`, await asUint8(p.processedBlob))
    if (p.thumbnailBlob) zip.addFile(`processing-blobs/${p.imageId}/thumbnail.bin`, await asUint8(p.thumbnailBlob))
    if (p.previewBlob) zip.addFile(`processing-blobs/${p.imageId}/preview.bin`, await asUint8(p.previewBlob))
  }
  zip.addFile('processing.json', jsonBytes(processingMetas))
  return zip.build()
}

export async function parseBackupBlob(blob: Blob): Promise<BackupPreview> {
  const entries = await readZip(blob)
  const manifestEntry = entries.find((e) => e.name === 'manifest.json')
  if (!manifestEntry) throw new Error('Invalid backup: missing manifest.json')
  const manifest = parseJson<BackupManifest>(manifestEntry.data, 'manifest.json')
  if (manifest.app !== 'docura' || manifest.version !== 1) throw new Error('Unsupported backup version')
  return { manifest }
}

export async function restoreBackup(blob: Blob, mode: 'merge' | 'replace'): Promise<BackupManifest> {
  const entries = await readZip(blob)
  const byName = new Map(entries.map((e) => [e.name, e.data]))
  const get = (name: string) => {
    const v = byName.get(name)
    if (!v) throw new Error(`Invalid backup: missing ${name}`)
    return v
  }
  const manifest = parseJson<BackupManifest>(get('manifest.json'), 'manifest.json')
  if (manifest.app !== 'docura' || manifest.version !== 1) throw new Error('Unsupported backup version')
  const documents = parseJson<DocumentRecord[]>(get('documents.json'), 'documents.json')
  const drafts = parseJson<PageDraft[]>(get('drafts.json'), 'drafts.json')
  const imageMetas = parseJson<StoredImageMeta[]>(get('images.json'), 'images.json')
  const processingMetas = parseJson<Array<Omit<ProcessedPage, 'processedBlob' | 'thumbnailBlob' | 'previewBlob'>>>(get('processing.json'), 'processing.json')

  const images = imageMetas.map((meta) => {
    const bytes = byName.get(`image-blobs/${meta.id}`)
    if (!bytes) throw new Error(`Invalid backup: missing image blob ${meta.id}`)
    return { ...meta, blob: new Blob([bytes as BlobPart], { type: meta.mimeType || 'image/jpeg' }) }
  })

  const processing: ProcessedPage[] = processingMetas.map((meta) => {
    const p = byName.get(`processing-blobs/${meta.imageId}/processed.bin`)
    const t = byName.get(`processing-blobs/${meta.imageId}/thumbnail.bin`)
    const v = byName.get(`processing-blobs/${meta.imageId}/preview.bin`)
    return {
      ...meta,
      processedBlob: p ? new Blob([p as BlobPart], { type: 'image/jpeg' }) : undefined,
      thumbnailBlob: t ? new Blob([t as BlobPart], { type: 'image/jpeg' }) : undefined,
      previewBlob: v ? new Blob([v as BlobPart], { type: 'image/jpeg' }) : undefined,
    }
  })

  await restoreBackupData({ documents, images, drafts, processing }, mode)
  return manifest
}
