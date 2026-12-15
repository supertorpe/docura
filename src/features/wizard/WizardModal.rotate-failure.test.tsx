import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import type { WizardContextType } from './wizardContext'
import { createWizardState, type WizardState } from './wizardState'
import type { OriginalImage } from '../../models/image'

const { mockPersistImage, mockDeletePersistedImage, mockPreloadDetection, mockRotateImageBlob, mockRotateQuad } = vi.hoisted(() => ({
  mockPersistImage: vi.fn(async () => {}),
  mockDeletePersistedImage: vi.fn(async () => {}),
  mockPreloadDetection: vi.fn(() => {}),
  mockRotateImageBlob: vi.fn(async () => ({ blob: new Blob(['rot']), width: 200, height: 100 })),
  mockRotateQuad: vi.fn(() => ({ quad: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 2 }], width: 200, height: 100 })),
}))

let wizardApi: WizardContextType

vi.mock('./wizardContext', () => ({ useWizard: () => wizardApi }))
vi.mock('../../services/db', () => ({
  persistImage: mockPersistImage, persistDraft: vi.fn(async () => {}), persistProcessing: vi.fn(async () => {}),
  loadDocumentsState: vi.fn(async () => []), getImagesByIds: vi.fn(async () => []), getProcessingByIds: vi.fn(async () => []),
  getDraftsByIds: vi.fn(async () => []), getDocument: vi.fn(async () => null), putDocument: vi.fn(async () => {}), deletePersistedImage: mockDeletePersistedImage,
}))
vi.mock('../../services/document-detection.service', () => ({ preloadDetection: mockPreloadDetection }))
vi.mock('../../services/camera.service', () => ({ captureFromVideo: vi.fn(), getTorchCapability: vi.fn(() => false), listVideoDevices: vi.fn(async () => []), setTorch: vi.fn(async () => {}), acquireCameraStream: vi.fn(async () => ({ getTracks: () => [], getVideoTracks: () => [] })), attachStreamToVideo: vi.fn(async () => {}), startCamera: vi.fn(async () => ({ getTracks: () => [] })), stopCamera: vi.fn() }))
vi.mock('../../services/document-actions', () => ({
  loadDocumentPages: vi.fn(async (): Promise<any> => []), removePageFromDocument: vi.fn(), reorderDocumentPage: vi.fn(), renameDocumentRecord: vi.fn(async () => ({})), createDocumentWithPage: vi.fn(async (p:any)=>({id:p.id,name:p.name,pageIds:[p.imageId],createdAt:p.now,updatedAt:p.now})), appendPageToDocument: vi.fn(async ()=>undefined) }))
vi.mock('../document/documentStore', () => ({ documentStore: { upsertDocument: vi.fn(), getDocument: vi.fn() } }))
vi.mock('../processing/processingStore', () => ({ processingStore: { getPage: vi.fn(() => null) } }))
vi.mock('../capture/captureImage', () => ({ originalImageFromBlob: vi.fn(), cameraErrorMessageKey: () => 'errors.cameraUnavailable' }))
vi.mock('../detection/rotation', () => ({ rotateImageBlob: mockRotateImageBlob, rotateQuad: mockRotateQuad }))
vi.mock('../detection/DetectionEditor', () => ({
  default: (props: any) => (
    <div data-testid="detection-editor">
      <button type="button" onClick={() => props.onRotate?.('cw')}>mock-rotate</button>
    </div>
  ),
}))
vi.mock('../processing/ProcessingEditor', () => ({ default: () => <div /> }))
vi.mock('../../i18n/index', () => ({ t: (k: string) => k }))

import WizardModal from './WizardModal'

function makeImage(overrides: Partial<OriginalImage> = {}): OriginalImage {
  return { id: 'img-1', name: 'capture.jpg', mimeType: 'image/jpeg', width: 100, height: 200, blob: new Blob(['x']), objectUrl: 'blob:img-1', createdAt: 1, source: 'import', ...overrides }
}

function makeWizardApi(initial?: any) {
  const [open, setOpen] = createSignal(initial?.open ?? true)
  const [state, setState] = createSignal<WizardState>(initial?.state ?? createWizardState({ mode: 'new-document', source: 'camera' }))
  const [currentImage, setCurrentImage] = createSignal<OriginalImage | null>(initial?.currentImage ?? null)
  const [currentDraft, setCurrentDraft] = createSignal<any>(initial?.currentDraft ?? null)
  const [pendingNewDocName, setPendingNewDocName] = createSignal(initial?.pendingNewDocName ?? '')
  const [targetDocumentId, setTargetDocumentId] = createSignal<string | null>(initial?.targetDocumentId ?? null)
  const [source, setSource] = createSignal<any>(initial?.source ?? 'camera')
  const api: WizardContextType = {
    state, open, mode: () => initial?.mode ?? 'new-document', source, openedFromLibrary: () => false,
    targetDocumentId, pendingNewDocId: () => null, pendingNewDocName, currentImage, currentDraft, loadError: () => null,
    openNewDocument: vi.fn(), openDocument: vi.fn(), openAddPage: vi.fn(), setSource, openEditPage: vi.fn(),
    close: vi.fn(() => setOpen(false)), setState, setCurrentImage, setCurrentDraft, setTargetDocumentId,
    setPendingNewDoc: vi.fn((_id: string, name: string) => { setPendingNewDocName(name); setTargetDocumentId(_id) }),
  }
  return api
}

describe('WizardModal rotate failure handling (F-12)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', '') })
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open') })
    Object.defineProperty(globalThis.URL, 'createObjectURL', { value: vi.fn(() => 'blob:rotated'), configurable: true })
    Object.defineProperty(globalThis.URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
  })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('keeps current image/draft when rotate persistence fails', async () => {
    mockPersistImage.mockRejectedValueOnce(new Error('disk full'))
    const img = makeImage({ id: 'img-rot', width: 100, height: 200 })
    wizardApi = makeWizardApi({
      state: { step: 1, maxVisited: 1, mode: 'new-document', source: 'import', docId: undefined },
      currentImage: img,
      currentDraft: { imageId: 'img-rot', corners: { tl: { x: 0, y: 0 }, tr: { x: 100, y: 0 }, br: { x: 100, y: 200 }, bl: { x: 0, y: 200 } }, source: 'manual', detection: null },
    })

    render(() => <WizardModal />)
    fireEvent.click(screen.getByRole('button', { name: 'mock-rotate' }))

    await waitFor(() => {
      expect(mockPersistImage).toHaveBeenCalled()
    })
    // state should remain unchanged
    expect(wizardApi.currentImage()?.width).toBe(100)
    expect(wizardApi.currentImage()?.height).toBe(200)
    expect(wizardApi.currentImage()?.objectUrl).toBe('blob:img-1')
    // old URL must not be revoked; new URL should be cleaned up
    expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith('blob:rotated')
    expect(globalThis.URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:img-1')
  })
})
