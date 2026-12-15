import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import type { WizardContextType } from './wizardContext'
import { createWizardState, type WizardState } from './wizardState'
import type { OriginalImage } from '../../models/image'

const {
  mockPersistImage, mockPersistDraft, mockPersistProcessing, mockLoadDocumentsState,
  mockGetImagesByIds, mockGetProcessingByIds, mockGetDraftsByIds, mockGetDocument, mockPutDocument,
  mockDeletePersistedImage, mockPreloadDetection,
  mockExportPdfBlob, mockExportZipBlob, mockExportPageBlob, mockDownloadBlob, mockLoadDocumentPages, mockLoadDocumentExportData,
} = vi.hoisted(() => ({
  mockPersistImage: vi.fn(async (): Promise<any> => undefined),
  mockPersistDraft: vi.fn(async (): Promise<any> => undefined),
  mockPersistProcessing: vi.fn(async (): Promise<any> => undefined),
  mockLoadDocumentsState: vi.fn(async (): Promise<any> => []),
  mockGetImagesByIds: vi.fn(async (): Promise<any> => []),
  mockGetProcessingByIds: vi.fn(async (): Promise<any> => []),
  mockGetDraftsByIds: vi.fn(async (): Promise<any> => []),
  mockGetDocument: vi.fn(async (): Promise<any> => null),
  mockPutDocument: vi.fn(async (): Promise<any> => undefined),
  mockDeletePersistedImage: vi.fn(async (): Promise<any> => undefined),
  mockPreloadDetection: vi.fn(() => {}),
  mockExportPdfBlob: vi.fn(async () => new Blob(['pdf'], { type: 'application/pdf' })),
  mockExportZipBlob: vi.fn(async () => new Blob(['zip'], { type: 'application/zip' })),
  mockExportPageBlob: vi.fn(async () => new Blob(['img'], { type: 'image/jpeg' })),
  mockDownloadBlob: vi.fn(),
  mockLoadDocumentPages: vi.fn(async (): Promise<any> => []),
  mockLoadDocumentExportData: vi.fn(async (): Promise<any> => null),
}))

let wizardApi: WizardContextType

vi.mock('./wizardContext', () => ({ useWizard: () => wizardApi }))
vi.mock('../../services/db', () => ({
  persistImage: mockPersistImage,
  persistDraft: mockPersistDraft,
  persistProcessing: mockPersistProcessing,
  loadDocumentsState: mockLoadDocumentsState,
  getImagesByIds: mockGetImagesByIds,
  getProcessingByIds: mockGetProcessingByIds,
  getDraftsByIds: mockGetDraftsByIds,
  getDocument: mockGetDocument,
  putDocument: mockPutDocument,
  deletePersistedImage: mockDeletePersistedImage,
}))
vi.mock('../../services/document-detection.service', () => ({ preloadDetection: mockPreloadDetection }))
vi.mock('../../services/camera.service', () => ({
  captureFromVideo: vi.fn(),
  getTorchCapability: vi.fn(() => false),
  listVideoDevices: vi.fn(async (): Promise<any> => []),
  setTorch: vi.fn(async (): Promise<any> => undefined),
  acquireCameraStream: vi.fn(async () => ({ getTracks: () => [], getVideoTracks: () => [] })),
  attachStreamToVideo: vi.fn(async () => {}),
  startCamera: vi.fn(async () => ({ getTracks: () => [] })),
  stopCamera: vi.fn(),
}))
vi.mock('../../services/document-actions', () => ({
  removePageFromDocument: vi.fn(),
  reorderDocumentPage: vi.fn(),
  renameDocumentRecord: vi.fn(async (id: string, name: string) => ({ id, name, pageIds: [], createdAt: 1, updatedAt: 2 })),
  createDocumentWithPage: vi.fn(async (p: any) => ({ id: p.id, name: p.name, pageIds: [p.imageId], createdAt: p.now, updatedAt: p.now })),
  appendPageToDocument: vi.fn(async (docId: string, imageId: string) => ({ id: docId, name: 'Doc', pageIds: [imageId], createdAt: 1, updatedAt: 2 })),
  loadDocumentPages: (...args: any[]) => (mockLoadDocumentPages as any)(...args),
  loadDocumentExportData: (...args: any[]) => (mockLoadDocumentExportData as any)(...args),
}))
vi.mock('../document/documentStore', () => ({ documentStore: { upsertDocument: vi.fn(), getDocument: vi.fn() } }))
vi.mock('../processing/processingStore', () => ({ processingStore: { getPage: vi.fn(() => null) } }))
vi.mock('../capture/captureImage', () => ({ originalImageFromBlob: vi.fn(), cameraErrorMessageKey: () => 'errors.cameraUnavailable' }))
vi.mock('../detection/DetectionEditor', () => ({ default: () => <div data-testid="detection-editor" /> }))
vi.mock('../processing/ProcessingEditor', () => ({ default: () => <div data-testid="processing-editor" /> }))
vi.mock('../../i18n/index', () => ({ t: (k: string) => k }))
vi.mock('../../services/export.service', () => ({
  exportPdfBlob: mockExportPdfBlob,
  exportZipBlob: mockExportZipBlob,
  exportPageBlob: mockExportPageBlob,
  downloadBlob: mockDownloadBlob,
}))

import WizardModal from './WizardModal'

function makeImage(overrides: Partial<OriginalImage> = {}): OriginalImage {
  return { id: 'img-1', name: 'capture.jpg', mimeType: 'image/jpeg', width: 100, height: 200, blob: new Blob(['x']), objectUrl: 'blob:img-1', createdAt: 1, source: 'import', ...overrides }
}

function makeWizardApi(initial?: Partial<{ open: boolean; state: WizardState; mode: any; source: any; currentImage?: OriginalImage | null; targetDocumentId?: string | null; pendingNewDocName?: string }>) {
  const [open, setOpen] = createSignal(initial?.open ?? true)
  const [state, setState] = createSignal<WizardState>(initial?.state ?? createWizardState({ mode: 'new-document', source: 'camera' }))
  const [currentImage, setCurrentImage] = createSignal<OriginalImage | null>(initial?.currentImage ?? null)
  const [currentDraft, setCurrentDraft] = createSignal<any>(null)
  const [pendingNewDocName, setPendingNewDocName] = createSignal(initial?.pendingNewDocName ?? '')
  const [targetDocumentId, setTargetDocumentId] = createSignal<string | null>(initial?.targetDocumentId ?? null)
  const [source, setSource] = createSignal<any>(initial?.source ?? 'camera')
  const api: WizardContextType = {
    state, open,
    mode: () => initial?.mode ?? 'new-document',
    source,
    openedFromLibrary: () => false,
    targetDocumentId,
    pendingNewDocId: () => null,
    pendingNewDocName,
    currentImage,
    currentDraft,
    loadError: () => null,
    openNewDocument: vi.fn(),
    openDocument: vi.fn(),
    openAddPage: vi.fn(),
    setSource,
    openEditPage: vi.fn(),
    close: vi.fn(() => setOpen(false)),
    setState,
    setCurrentImage,
    setCurrentDraft,
    setTargetDocumentId,
    setPendingNewDoc: vi.fn((_id: string, name: string) => { setPendingNewDocName(name); setTargetDocumentId(_id) }),
  }
  return api
}

describe('WizardModal export/share safety net', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', '') })
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open') })
    Object.defineProperty(globalThis.URL, 'createObjectURL', { value: vi.fn(() => 'blob:preview'), configurable: true })
    Object.defineProperty(globalThis.URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
  })
  afterEach(() => cleanup())

  function setupDocumentStep() {
    const pageImg = makeImage({ id: 'p1', name: 'p1.jpg' })
    mockLoadDocumentPages.mockResolvedValue([{ id: pageImg.id, name: pageImg.name, url: pageImg.objectUrl }] as any)
    mockLoadDocumentExportData.mockResolvedValue({
      doc: { id: 'doc-1', name: 'My Doc', pageIds: ['p1'], createdAt: 1, updatedAt: 1 },
      images: [pageImg],
      drafts: [{ imageId: 'p1', corners: [{x:0,y:0},{x:100,y:0},{x:100,y:200},{x:0,y:200}], source: 'manual', detection: null }],
      processing: [],
    } as any)
    wizardApi = makeWizardApi({ state: { step: 3, maxVisited: 3, mode: 'new-document', source: 'camera', docId: 'doc-1' }, targetDocumentId: 'doc-1', pendingNewDocName: 'My Doc' })
  }

  it('exports PDF from document step and downloads it', async () => {
    setupDocumentStep()
    render(() => <WizardModal />)
    await waitFor(() => expect(screen.getByText('My Doc')).toBeTruthy())

    fireEvent.click(screen.getByLabelText('export.export'))
    await waitFor(() => expect(screen.getByRole('menuitem', { name: /export\.pdf/i })).toBeTruthy())
    fireEvent.click(screen.getByRole('menuitem', { name: /export\.pdf/i }))

    expect(await screen.findByRole('dialog', { name: 'export.options' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'export.pdf' }))

    await waitFor(() => {
      expect(mockExportPdfBlob).toHaveBeenCalled()
      expect(mockDownloadBlob).toHaveBeenCalled()
    })
    const [blob, name] = mockDownloadBlob.mock.calls[0]
    expect(blob).toBeInstanceOf(Blob)
    expect(name).toMatch(/\.pdf$/)
  })

  it('shares images by falling back to download when Web Share is unavailable', async () => {
    setupDocumentStep()
    // ensure no share API
    const nav: any = globalThis.navigator
    const originalShare = nav.share
    const originalCanShare = nav.canShare
    nav.share = undefined
    nav.canShare = undefined

    render(() => <WizardModal />)
    await waitFor(() => expect(screen.getByText('My Doc')).toBeTruthy())

    fireEvent.click(screen.getByLabelText('export.share'))
    await waitFor(() => expect(screen.getByText('wizard.exportImages')).toBeTruthy())
    fireEvent.click(screen.getByText('wizard.exportImages'))

    await waitFor(() => {
      expect(mockExportPageBlob).toHaveBeenCalled()
      expect(mockDownloadBlob).toHaveBeenCalled()
    })
    const [, name] = mockDownloadBlob.mock.calls[0]
    expect(name).toMatch(/My-Doc-1\.(jpg|png)$/)

    nav.share = originalShare
    nav.canShare = originalCanShare
  })
})
