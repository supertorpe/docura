import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import type { WizardContextType } from './wizardContext'
import { createWizardState, type WizardState } from './wizardState'
import type { OriginalImage } from '../../models/image'

const {
  mockPersistImage, mockPersistDraft, mockPersistProcessing, mockLoadDocumentsState,
  mockGetImagesByIds, mockGetProcessingByIds, mockGetDraftsByIds, mockGetDocument, mockPutDocument,
  mockDeletePersistedImage, mockPreloadDetection, mockOriginalImageFromBlob,
  mockUpsertDocument, mockCreateDocumentWithPage, mockAppendPageToDocument, mockLoadDocumentPages,
  mockCreateDocumentWithPageAndProcessing, mockAppendPageToDocumentAndProcessing,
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
  mockOriginalImageFromBlob: vi.fn(),
  mockUpsertDocument: vi.fn() as any,
  mockCreateDocumentWithPage: vi.fn(async (p: any) => ({ id: p.id, name: p.name, pageIds: [p.imageId], createdAt: p.now, updatedAt: p.now })),
  mockAppendPageToDocument: vi.fn(async (docId: string, imageId: string) => ({ id: docId, name: 'Doc', pageIds: [imageId], createdAt: 1, updatedAt: 2 })),
  mockCreateDocumentWithPageAndProcessing: vi.fn(async (p: any) => ({ id: p.id, name: p.name, pageIds: [p.imageId], createdAt: p.now, updatedAt: p.now })),
  mockAppendPageToDocumentAndProcessing: vi.fn(async (docId: string, imageId: string) => ({ id: docId, name: 'Doc', pageIds: [imageId], createdAt: 1, updatedAt: 2 })),
  mockLoadDocumentPages: vi.fn(async (): Promise<any> => []),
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
  createDocumentWithPage: (...args: any[]) => (mockCreateDocumentWithPage as any)(...args),
  appendPageToDocument: (...args: any[]) => (mockAppendPageToDocument as any)(...args),
  createDocumentWithPageAndProcessing: (...args: any[]) => (mockCreateDocumentWithPageAndProcessing as any)(...args),
  appendPageToDocumentAndProcessing: (...args: any[]) => (mockAppendPageToDocumentAndProcessing as any)(...args),
  loadDocumentPages: (...args: any[]) => (mockLoadDocumentPages as any)(...args),
}))
vi.mock('../document/documentStore', () => ({ documentStore: { upsertDocument: mockUpsertDocument, getDocument: vi.fn() } }))
vi.mock('../processing/processingStore', () => ({ processingStore: { getPage: vi.fn(() => null) } }))
vi.mock('../capture/captureImage', () => ({
  originalImageFromBlob: (...args: any[]) => (mockOriginalImageFromBlob as any)(...args),
  cameraErrorMessageKey: () => 'errors.cameraUnavailable',
}))
vi.mock('../detection/DetectionEditor', () => ({
  default: (props: any) => {
    setTimeout(() => props.onStateChange?.({ corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }], valid: true, source: 'manual', detection: null }), 0)
    return (
      <div data-testid="detection-editor">
        <span>{props.image?.id}</span>
      </div>
    )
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

describe('WizardModal (safety net)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', '') })
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open') })
    mockLoadDocumentsState.mockResolvedValue([] as any)
    mockGetImagesByIds.mockResolvedValue([] as any)
    mockGetProcessingByIds.mockResolvedValue([] as any)
    mockGetDraftsByIds.mockResolvedValue([] as any)
    wizardApi = makeWizardApi()
  })
  afterEach(() => cleanup())

  it('renders capture step choose actions when opened for a new document', () => {
    render(() => <WizardModal />)
    expect(screen.getByText('wizard.photo')).toBeTruthy()
    expect(screen.getByText('wizard.import')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'wizard.newDocument' })).toBeTruthy()
    expect(mockPreloadDetection).toHaveBeenCalled()
  })

  it('imports a file, persists the image, and advances to detect step', async () => {
    const img = makeImage()
    mockOriginalImageFromBlob.mockResolvedValue(img)
    const { container } = render(() => <WizardModal />)

    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(['img'], 'scan.jpg', { type: 'image/jpeg' })
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    fireEvent.change(input)

    await waitFor(() => {
      expect(mockPersistImage).toHaveBeenCalledWith(img)
      expect(wizardApi.currentImage()?.id).toBe('img-1')
      expect(wizardApi.state().step).toBe(1)
    })
    expect(screen.getByTestId('detection-editor')).toBeTruthy()
  })

  it('close button closes the wizard', async () => {
    render(() => <WizardModal />)
    fireEvent.click(screen.getByLabelText('nav.close'))
    await waitFor(() => {
      expect((wizardApi.close as any)).toHaveBeenCalled()
    })
  })

  it('Escape/cancel asks for confirmation when there is unsaved work, then discards on confirm', async () => {
    wizardApi = makeWizardApi({
      state: { step: 1, maxVisited: 1, mode: 'new-document', source: 'import', docId: undefined },
      currentImage: makeImage(),
    })
    const { container } = render(() => <WizardModal />)

    const dialog = container.querySelector('dialog') as HTMLDialogElement
    dialog.dispatchEvent(new Event('cancel', { bubbles: false, cancelable: true }))

    expect(await screen.findByText('wizard.discardScanTitle')).toBeTruthy()
    expect((wizardApi.close as any)).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'wizard.discardScan' }))
    await waitFor(() => {
      expect((wizardApi.close as any)).toHaveBeenCalled()
    })
  })

  it('Escape/cancel keeps editing when discard confirmation is cancelled', async () => {
    wizardApi = makeWizardApi({
      state: { step: 1, maxVisited: 1, mode: 'new-document', source: 'import', docId: undefined },
      currentImage: makeImage(),
    })
    const { container } = render(() => <WizardModal />)

    const dialog = container.querySelector('dialog') as HTMLDialogElement
    dialog.dispatchEvent(new Event('cancel', { bubbles: false, cancelable: true }))
    expect(await screen.findByText('wizard.discardScanTitle')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'wizard.keepEditing' }))
    await waitFor(() => {
      expect(screen.queryByText('wizard.discardScanTitle')).toBeNull()
    })
    expect((wizardApi.close as any)).not.toHaveBeenCalled()
  })

  it('process step: Next saves processing and advances to document step', async () => {
    const img = makeImage()
    wizardApi = makeWizardApi({ state: { step: 2, maxVisited: 2, mode: 'new-document', source: 'import', docId: undefined }, currentImage: img })
    // provide a draft so canNext() allows proceed (needs currentImage + currentDraft)
    wizardApi.setCurrentDraft({ imageId: img.id, corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }], source: 'manual', detection: null })
    mockLoadDocumentsState.mockResolvedValue([] as any)
    mockGetDocument.mockResolvedValue({ id: 'doc-new', name: 'Doc', pageIds: [], createdAt: 1, updatedAt: 1 } as any)
    mockPutDocument.mockResolvedValue(undefined as any)

    render(() => <WizardModal />)
    expect(screen.getByTestId('processing-editor')).toBeTruthy()

    const next = screen.getByRole('button', { name: /wizard\.next/ })
    await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(next)

    await waitFor(() => {
      expect(wizardApi.state().step).toBe(3)
    })
  })

  it('process step: Save & scan next saves page and returns to capture for same document', async () => {
    const img = makeImage()
    const openAddPage = vi.fn()
    wizardApi = makeWizardApi({ state: { step: 2, maxVisited: 2, mode: 'new-document', source: 'import', docId: undefined }, currentImage: img, targetDocumentId: null })
    ;(wizardApi as any).openAddPage = openAddPage
    wizardApi.setCurrentDraft({ imageId: img.id, corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }], source: 'manual', detection: null })
    mockLoadDocumentsState.mockResolvedValue([] as any)

    render(() => <WizardModal />)

    const scanNext = screen.getByRole('button', { name: 'wizard.saveAndScanNext' })
    await waitFor(() => expect((scanNext as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(scanNext)

    await waitFor(() => {
      expect(mockCreateDocumentWithPageAndProcessing).toHaveBeenCalled()
      expect(openAddPage).toHaveBeenCalledWith(expect.any(String))
    })
  })

  it('renders document step and shows export/share options', async () => {
    const pageImg = makeImage({ id: 'p1', name: 'p1.jpg' })
    mockLoadDocumentPages.mockResolvedValue([{ id: pageImg.id, name: pageImg.name, url: pageImg.objectUrl }] as any)
    mockGetDraftsByIds.mockResolvedValue([] as any)
    wizardApi = makeWizardApi({ state: { step: 3, maxVisited: 3, mode: 'new-document', source: 'camera', docId: 'doc-1' }, targetDocumentId: 'doc-1', pendingNewDocName: 'My Doc' })

    const { container } = render(() => <WizardModal />)
    await waitFor(() => {
      expect(container.textContent).toContain('My Doc')
    })

    fireEvent.click(screen.getByLabelText('export.export'))
    await waitFor(() => expect(screen.getByText('wizard.exportZip')).toBeTruthy())
    expect(screen.getByText('wizard.exportImages')).toBeTruthy()
    expect(screen.getByText('export.pdf')).toBeTruthy()

    fireEvent.click(screen.getByLabelText('export.share'))
    await waitFor(() => expect(screen.getAllByText('export.pdf').length).toBeGreaterThan(0))
  })

  it('process step: reports error and does not advance when document creation fails (F-12 safety net)', async () => {
    const img = makeImage()
    wizardApi = makeWizardApi({ state: { step: 2, maxVisited: 2, mode: 'new-document', source: 'import', docId: undefined }, currentImage: img })
    wizardApi.setCurrentDraft({ imageId: img.id, corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }], source: 'manual', detection: null })
    mockLoadDocumentsState.mockResolvedValue([] as any)
    mockCreateDocumentWithPageAndProcessing.mockRejectedValueOnce(new Error('db fail'))

    render(() => <WizardModal />)
    const next = screen.getByRole('button', { name: /wizard\.next/ })
    await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(next)

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('errors.saveFailed')
    })
    expect(wizardApi.state().step).toBe(2)
  })
})
