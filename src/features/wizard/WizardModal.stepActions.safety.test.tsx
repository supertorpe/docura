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
  removePageFromDocument: vi.fn(),
  reorderDocumentPage: vi.fn(),
  renameDocumentRecord: vi.fn(async (id: string, name: string) => ({ id, name, pageIds: [], createdAt: 1, updatedAt: 2 })),
  createDocumentWithPage: vi.fn(async (p: any) => ({ id: p.id, name: p.name, pageIds: [p.imageId], createdAt: p.now, updatedAt: p.now })),
  appendPageToDocument: vi.fn(async (docId: string, imageId: string) => ({ id: docId, name: 'Doc', pageIds: [imageId], createdAt: 1, updatedAt: 2 })),
}))
vi.mock('../document/documentStore', () => ({ documentStore: { upsertDocument: vi.fn(), getDocument: vi.fn() } }))
vi.mock('../processing/processingStore', () => ({ processingStore: { getPage: vi.fn(() => null) } }))
vi.mock('../capture/captureImage', () => ({ originalImageFromBlob: vi.fn(), cameraErrorMessageKey: () => 'errors.cameraUnavailable' }))
vi.mock('../detection/DetectionEditor', () => ({
  default: (props: any) => {
    queueMicrotask(() => props.onChange?.({ corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }], valid: true, source: 'manual', detection: null }))
    return <div data-testid="detection-editor">detect:{props.image?.id}</div>
  },
}))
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

describe('WizardModal step actions (safety net)', () => {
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

  it('detect step Next persists draft and advances to process step', async () => {
    const img = makeImage({ id: 'img-detect' })
    wizardApi = makeWizardApi({
      state: { step: 1, maxVisited: 1, mode: 'new-document', source: 'import', docId: undefined },
      currentImage: img,
    })

    render(() => <WizardModal />)
    expect(screen.getByTestId('detection-editor')).toBeTruthy()

    const next = screen.getByRole('button', { name: /wizard\.next/ })
    await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(next)

    await waitFor(() => {
      expect(mockPersistDraft).toHaveBeenCalledWith(expect.objectContaining({ imageId: 'img-detect', source: 'manual' }))
      expect(wizardApi.state().step).toBe(2)
      expect(wizardApi.currentDraft()?.imageId).toBe('img-detect')
    })
  })

  it('back from detect step in new-document mode discards transient image and returns to capture', async () => {
    const img = makeImage({ id: 'img-back' })
    wizardApi = makeWizardApi({
      state: { step: 1, maxVisited: 1, mode: 'new-document', source: 'import', docId: undefined },
      currentImage: img,
    })

    render(() => <WizardModal />)
    const back = screen.getByRole('button', { name: /processing\.back/ })
    fireEvent.click(back)

    await waitFor(() => {
      expect(mockDeletePersistedImage).toHaveBeenCalledWith('img-back')
      expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith('blob:img-1')
      expect(wizardApi.currentImage()).toBeNull()
      expect(wizardApi.state().step).toBe(0)
    })
  })

  it('close on detect step asks for confirmation, then discards transient imported image and closes', async () => {
    const img = makeImage({ id: 'img-close' })
    wizardApi = makeWizardApi({
      state: { step: 1, maxVisited: 1, mode: 'new-document', source: 'import', docId: undefined },
      currentImage: img,
    })

    render(() => <WizardModal />)
    fireEvent.click(screen.getByLabelText('nav.close'))

    expect(await screen.findByText('wizard.discardScanTitle')).toBeTruthy()
    expect(mockDeletePersistedImage).not.toHaveBeenCalled()
    expect((wizardApi.close as any)).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'wizard.discardScan' }))

    await waitFor(() => {
      expect(mockDeletePersistedImage).toHaveBeenCalledWith('img-close')
      expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith('blob:img-1')
      expect((wizardApi.close as any)).toHaveBeenCalled()
    })
  })

  it('back from process step returns to detect step without discarding image', async () => {
    const img = makeImage({ id: 'img-proc' })
    wizardApi = makeWizardApi({
      state: { step: 2, maxVisited: 2, mode: 'new-document', source: 'import', docId: undefined },
      currentImage: img,
    })
    wizardApi.setCurrentDraft({ imageId: img.id, corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }], source: 'manual', detection: null })

    render(() => <WizardModal />)
    fireEvent.click(screen.getByRole('button', { name: /processing\.back/ }))

    await waitFor(() => {
      expect(wizardApi.state().step).toBe(1)
      expect(wizardApi.currentImage()?.id).toBe('img-proc')
    })
    expect(mockDeletePersistedImage).not.toHaveBeenCalled()
  })
})
