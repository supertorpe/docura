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
  mockUpsertDocument, mockLoadDocumentPages,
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
  mockAppendPageToDocument: vi.fn(async (docId: string, imageId: string) => ({ id: docId, name: 'Existing Doc', pageIds: ['p-old', imageId], createdAt: 1, updatedAt: 2 })),
  mockCreateDocumentWithPageAndProcessing: vi.fn(async (p: any) => ({ id: p.id, name: p.name, pageIds: [p.imageId], createdAt: p.now, updatedAt: p.now })),
  mockAppendPageToDocumentAndProcessing: vi.fn(async (docId: string, imageId: string) => ({ id: docId, name: 'Existing Doc', pageIds: ['p-old', imageId], createdAt: 1, updatedAt: 2 })),
  mockUpsertDocument: vi.fn() as any,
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
  removePageFromDocument: (...args: any[]) => (mockRemovePageFromDocument as any)(...args),
  reorderDocumentPage: (...args: any[]) => (mockReorderDocumentPage as any)(...args),
  renameDocumentRecord: (...args: any[]) => (mockRenameDocumentRecord as any)(...args),
  createDocumentWithPage: (...args: any[]) => (mockCreateDocumentWithPage as any)(...args),
  appendPageToDocument: (...args: any[]) => (mockAppendPageToDocument as any)(...args),
  createDocumentWithPageAndProcessing: (...args: any[]) => (mockCreateDocumentWithPageAndProcessing as any)(...args),
  appendPageToDocumentAndProcessing: (...args: any[]) => (mockAppendPageToDocumentAndProcessing as any)(...args),
  loadDocumentPages: (...args: any[]) => (mockLoadDocumentPages as any)(...args),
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

describe('WizardModal document/page actions (safety net)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', '') })
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open') })
    Object.defineProperty(globalThis.URL, 'createObjectURL', { value: vi.fn(() => 'blob:preview'), configurable: true })
    Object.defineProperty(globalThis.URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
    vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue('doc-new-uuid' as any)
    mockLoadDocumentsState.mockResolvedValue([] as any)
    mockGetImagesByIds.mockResolvedValue([] as any)
    mockGetProcessingByIds.mockResolvedValue([] as any)
    mockGetDraftsByIds.mockResolvedValue([] as any)
  })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('new-document process done creates and persists a document with the processed page', async () => {
    const img = makeImage({ id: 'img-new' })
    wizardApi = makeWizardApi({
      state: { step: 2, maxVisited: 2, mode: 'new-document', source: 'import', docId: undefined },
      currentImage: img,
      pendingNewDocName: 'My Scan',
    })
    wizardApi.setCurrentDraft({ imageId: img.id, corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }], source: 'manual', detection: null })

    render(() => <WizardModal />)
    const next = screen.getByRole('button', { name: /wizard\.next/ })
    await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(next)

    await waitFor(() => {
      expect(mockCreateDocumentWithPageAndProcessing).toHaveBeenCalled()
      expect(wizardApi.state().step).toBe(3)
    })
    expect(mockCreateDocumentWithPageAndProcessing).toHaveBeenCalledWith(expect.objectContaining({ id: 'doc-new-uuid', name: 'My Scan', imageId: 'img-new' }))
    expect(mockUpsertDocument).toHaveBeenCalledWith(expect.objectContaining({ id: 'doc-new-uuid', pageIds: ['img-new'] }))
    expect(wizardApi.targetDocumentId()).toBe('doc-new-uuid')
  })

  it('add-page process done adds page to existing target document when missing', async () => {
    const img = makeImage({ id: 'img-added' })
    wizardApi = makeWizardApi({
      state: { step: 2, maxVisited: 2, mode: 'add-page', source: 'import', docId: 'doc-1' },
      currentImage: img,
      targetDocumentId: 'doc-1',
      pendingNewDocName: 'Existing Doc',
    })
    wizardApi.setCurrentDraft({ imageId: img.id, corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }], source: 'manual', detection: null })
    mockGetDocument.mockResolvedValue({ id: 'doc-1', name: 'Existing Doc', pageIds: ['p-old'], createdAt: 1, updatedAt: 1 } as any)

    render(() => <WizardModal />)
    const next = screen.getByRole('button', { name: /wizard\.next/ })
    await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(next)

    await waitFor(() => {
      expect(mockAppendPageToDocumentAndProcessing).toHaveBeenCalledWith('doc-1', 'img-added', null)
      expect(wizardApi.state().step).toBe(3)
    })
    expect(mockUpsertDocument).toHaveBeenCalledWith(expect.objectContaining({ id: 'doc-1', pageIds: ['p-old', 'img-added'] }))
  })

  it('remove page asks for confirmation then removes and refreshes list', async () => {
    const p1 = makeImage({ id: 'p1', name: 'p1.jpg', objectUrl: 'blob:p1' })
    const p2 = makeImage({ id: 'p2', name: 'p2.jpg', objectUrl: 'blob:p2' })
    mockLoadDocumentPages.mockResolvedValue([{ id: p1.id, name: p1.name, url: p1.objectUrl }, { id: p2.id, name: p2.name, url: p2.objectUrl }] as any)
    wizardApi = makeWizardApi({ state: { step: 3, maxVisited: 3, mode: 'new-document', source: 'camera', docId: 'doc-1' }, targetDocumentId: 'doc-1', pendingNewDocName: 'My Doc' })

    render(() => <WizardModal />)
    await waitFor(() => expect(screen.getAllByTitle('document.delete').length).toBeGreaterThan(0))

    // click delete on first page (only page delete buttons exist before confirm dialog)
    const deleteButtons = screen.getAllByRole('button', { name: 'document.delete' })
    expect(deleteButtons.length).toBeGreaterThan(0)
    await fireEvent.click(deleteButtons[0])

    // confirm dialog appears
    await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeTruthy())
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement
    const confirm = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.includes('document.delete'))
    expect(confirm).toBeTruthy()
    await fireEvent.click(confirm!)

    await waitFor(() => {
      expect(mockRemovePageFromDocument).toHaveBeenCalledWith('doc-1', 'p1')
    })
  })

  it('reorder page calls reorder action with from/to indexes', async () => {
    const p1 = makeImage({ id: 'p1', name: 'p1.jpg', objectUrl: 'blob:p1' })
    const p2 = makeImage({ id: 'p2', name: 'p2.jpg', objectUrl: 'blob:p2' })
    mockLoadDocumentPages.mockResolvedValue([{ id: p1.id, name: p1.name, url: p1.objectUrl }, { id: p2.id, name: p2.name, url: p2.objectUrl }] as any)
    wizardApi = makeWizardApi({ state: { step: 3, maxVisited: 3, mode: 'new-document', source: 'camera', docId: 'doc-1' }, targetDocumentId: 'doc-1', pendingNewDocName: 'My Doc' })

    render(() => <WizardModal />)
    await waitFor(() => expect(screen.getAllByTitle('wizard.moveRight').length).toBeGreaterThan(0))

    fireEvent.click(screen.getAllByTitle('wizard.moveRight')[0])

    await waitFor(() => {
      expect(mockReorderDocumentPage).toHaveBeenCalledWith('doc-1', 0, 1)
    })
  })

  it('rename commits document name via rename action', async () => {
    const p1 = makeImage({ id: 'p1', name: 'p1.jpg', objectUrl: 'blob:p1' })
    mockLoadDocumentPages.mockResolvedValue([{ id: p1.id, name: p1.name, url: p1.objectUrl }] as any)
    wizardApi = makeWizardApi({ state: { step: 3, maxVisited: 3, mode: 'new-document', source: 'camera', docId: 'doc-1' }, targetDocumentId: 'doc-1', pendingNewDocName: 'My Doc' })

    render(() => <WizardModal />)
    const input = await screen.findByLabelText('document.name') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'Renamed Doc' } })

    await waitFor(() => {
      expect(mockRenameDocumentRecord).toHaveBeenCalledWith('doc-1', 'Renamed Doc')
    })
  })
})
