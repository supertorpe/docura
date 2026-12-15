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
  mockRemovePageFromDocument, mockReorderDocumentPage, mockRenameDocumentRecord,
  mockCreateDocumentWithPage, mockAppendPageToDocument,
  mockCreateDocumentWithPageAndProcessing, mockAppendPageToDocumentAndProcessing,
  mockUpsertDocument,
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
  mockRemovePageFromDocument: vi.fn(async () => ({ id: 'doc-1', name: 'My Doc', pageIds: ['p2'], createdAt: 1, updatedAt: 2 })),
  mockReorderDocumentPage: vi.fn(async () => ({ id: 'doc-1', name: 'My Doc', pageIds: ['p2', 'p1'], createdAt: 1, updatedAt: 2 })),
  mockRenameDocumentRecord: vi.fn(async (id: string, name: string) => ({ id, name, pageIds: ['p1', 'p2'], createdAt: 1, updatedAt: 2 })),
  mockCreateDocumentWithPage: vi.fn(async (p: any) => ({ id: p.id, name: p.name, pageIds: [p.imageId], createdAt: p.now, updatedAt: p.now })),
  mockAppendPageToDocument: vi.fn(async (_docId: string, _imageId: string) => undefined),
  mockCreateDocumentWithPageAndProcessing: vi.fn(async (p: any) => ({ id: p.id, name: p.name, pageIds: [p.imageId], createdAt: p.now, updatedAt: p.now })),
  mockAppendPageToDocumentAndProcessing: vi.fn(async (_docId: string, _imageId: string) => undefined),
  mockUpsertDocument: vi.fn() as any,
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
  loadDocumentPages: vi.fn(async (): Promise<any> => []),
  removePageFromDocument: (...args: any[]) => (mockRemovePageFromDocument as any)(...args),
  reorderDocumentPage: (...args: any[]) => (mockReorderDocumentPage as any)(...args),
  renameDocumentRecord: (...args: any[]) => (mockRenameDocumentRecord as any)(...args),
  createDocumentWithPage: (...args: any[]) => (mockCreateDocumentWithPage as any)(...args),
  appendPageToDocument: (...args: any[]) => (mockAppendPageToDocument as any)(...args),
  createDocumentWithPageAndProcessing: (...args: any[]) => (mockCreateDocumentWithPageAndProcessing as any)(...args),
  appendPageToDocumentAndProcessing: (...args: any[]) => (mockAppendPageToDocumentAndProcessing as any)(...args),
}))
vi.mock('../document/documentStore', () => ({ documentStore: { upsertDocument: mockUpsertDocument, getDocument: vi.fn() } }))
vi.mock('../processing/processingStore', () => ({ processingStore: { getPage: vi.fn(() => null) } }))
vi.mock('../capture/captureImage', () => ({ originalImageFromBlob: vi.fn(), cameraErrorMessageKey: () => 'errors.cameraUnavailable' }))
vi.mock('../detection/DetectionEditor', () => ({ default: () => <div data-testid="detection-editor" /> }))
vi.mock('../processing/ProcessingEditor', () => ({
  default: (props: any) => {
    props.registerSaveAction?.(async () => true)
    return <div data-testid="processing-editor">processing:{props.image?.id}</div>
  },
}))
vi.mock('../../i18n/index', () => ({ t: (k: string) => k }))

import WizardModal from './WizardModal'

function makeImage(overrides: Partial<OriginalImage> = {}): OriginalImage {
  return { id: 'img-1', name: 'capture.jpg', mimeType: 'image/jpeg', width: 100, height: 200, blob: new Blob(['x']), objectUrl: 'blob:img-1', createdAt: 1, source: 'import', ...overrides }
}

function makeWizardApi(initial?: Partial<{ open: boolean; state: WizardState; mode: any; source: any; currentImage?: OriginalImage | null; targetDocumentId?: string | null; pendingNewDocName?: string; openedFromLibrary?: boolean }>) {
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
    openedFromLibrary: () => !!initial?.openedFromLibrary,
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

describe('WizardModal safety net (extra)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', '') })
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open') })
    Object.defineProperty(globalThis.URL, 'createObjectURL', { value: vi.fn(() => 'blob:preview'), configurable: true })
    Object.defineProperty(globalThis.URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
    mockLoadDocumentsState.mockResolvedValue([] as any)
    mockGetImagesByIds.mockResolvedValue([] as any)
    mockGetProcessingByIds.mockResolvedValue([] as any)
    mockGetDraftsByIds.mockResolvedValue([] as any)
  })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('add-page process done does not duplicate page when image already in document', async () => {
    const img = makeImage({ id: 'img-added' })
    wizardApi = makeWizardApi({
      state: { step: 2, maxVisited: 2, mode: 'add-page', source: 'import', docId: 'doc-1' },
      currentImage: img,
      targetDocumentId: 'doc-1',
      pendingNewDocName: 'Existing Doc',
    })
    wizardApi.setCurrentDraft({ imageId: img.id, corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }], source: 'manual', detection: null })
    mockGetDocument.mockResolvedValue({ id: 'doc-1', name: 'Existing Doc', pageIds: ['img-added'], createdAt: 1, updatedAt: 1 } as any)

    render(() => <WizardModal />)
    const next = screen.getByRole('button', { name: /wizard\.next/ })
    await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(next)

    await waitFor(() => {
      expect(wizardApi.state().step).toBe(3)
    })
    // Boundary moved to service (F-01): hook delegates to appendPageToDocument.
    expect(mockAppendPageToDocumentAndProcessing).toHaveBeenCalledWith('doc-1', 'img-added', null)
    // Existing doc already contained the image; store must not be upserted with a duplicate.
    expect(mockUpsertDocument).not.toHaveBeenCalled()
  })
})
