import { describe, expect, it, vi, beforeEach } from 'vitest'
import type { OriginalImage } from '../models/image'
import type { PageDraft } from '../models/detection'
import type { ProcessedPage } from '../models/processing'

const renderProcessedCanvasMock = vi.fn()
const canvasToBlobMock = vi.fn()

vi.mock('./renderProcessed', () => ({
  canvasToBlob: (...args: unknown[]) => canvasToBlobMock(...args),
  renderProcessedCanvas: (...args: unknown[]) => renderProcessedCanvasMock(...args),
  sameCorners: (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b),
  EXPORT_JPEG_QUALITY: 0.92,
}))

const addPage = vi.fn(() => ({ drawRectangle: vi.fn(), drawImage: vi.fn() }))
const embedJpg = vi.fn(async () => ({ width: 300, height: 400 }))
const save = vi.fn(async () => new Uint8Array([1, 2, 3]))

vi.mock('pdf-lib', () => ({
  PDFDocument: { create: vi.fn(async () => ({ addPage, embedJpg, save })) },
  PageSizes: { A4: [595.28, 841.89], Letter: [612, 792] },
  rgb: vi.fn(() => ({})),
}))

function makeCanvas(width = 100, height = 200): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function makeImage(overrides: Partial<OriginalImage> = {}): OriginalImage {
  return {
    id: 'img-1',
    blob: new Blob(['img'], { type: 'image/jpeg' }),
    mimeType: 'image/jpeg',
    width: 100,
    height: 200,
    name: 'photo.jpg',
    source: 'camera',
    createdAt: 1,
    objectUrl: 'blob:img-1',
    ...overrides,
  }
}

function makeDraft(overrides: Partial<PageDraft> = {}): PageDraft {
  return {
    imageId: 'img-1',
    corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }],
    detection: null,
    source: 'manual',
    ...overrides,
  }
}

function makeProcessed(overrides: Partial<ProcessedPage> = {}): ProcessedPage {
  return {
    imageId: 'img-1',
    corners: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }],
    sourceWidth: 100,
    sourceHeight: 200,
    settings: { enhancement: 'original', rotation: 0, brightness: 0, contrast: 0 },
    previewBlob: new Blob(['preview'], { type: 'image/jpeg' }),
    ...overrides,
  }
}

describe('export.service (safety net)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 100, height: 200, close: vi.fn() })))
  })

  it('exportPageBlob prefers processed preview blob when present (consistent export source)', async () => {
    const processedBlob = new Blob(['processed-preview'], { type: 'image/jpeg' })
    const { exportPageBlob } = await import('./export.service')
    const image = makeImage()
    const draft = makeDraft()
    const processed = makeProcessed({ previewBlob: processedBlob, settings: { enhancement: 'bw', rotation: 90, brightness: 1, contrast: 2 } })

    const result = await exportPageBlob(image, draft, processed, 'image/jpeg')

    expect(result).toBe(processedBlob)
    expect(renderProcessedCanvasMock).not.toHaveBeenCalled()
  })

  it('exportPageBlob renders from draft+settings when no processed preview blob exists', async () => {
    const canvas = makeCanvas()
    const out = new Blob(['out'], { type: 'image/jpeg' })
    renderProcessedCanvasMock.mockResolvedValue(canvas)
    canvasToBlobMock.mockResolvedValue(out)

    const { exportPageBlob } = await import('./export.service')
    const image = makeImage()
    const draft = makeDraft()
    const processed = makeProcessed({ previewBlob: undefined, settings: { enhancement: 'bw', rotation: 90, brightness: 1, contrast: 2 } })

    const result = await exportPageBlob(image, draft, processed, 'image/jpeg')

    expect(renderProcessedCanvasMock).toHaveBeenCalledWith(image.blob, draft.corners, processed.settings)
    expect(canvasToBlobMock).toHaveBeenCalledWith(canvas, 'image/jpeg', 0.92)
    expect(result).toBe(out)
  })

  it('exportPageBlob falls back to original image when no draft corners', async () => {
    const out = new Blob(['out'], { type: 'image/png' })
    canvasToBlobMock.mockResolvedValue(out)
    const getContext = vi.fn(() => ({ drawImage: vi.fn() }))
    const origCreate = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreate(tag)
      if (tag === 'canvas') {
        ;(el as HTMLCanvasElement).getContext = getContext as any
        ;(el as HTMLCanvasElement).toBlob = (cb: any) => cb(out)
      }
      return el
    })

    const { exportPageBlob } = await import('./export.service')
    const image = makeImage()
    const result = await exportPageBlob(image, undefined, undefined, 'image/png')

    expect(renderProcessedCanvasMock).not.toHaveBeenCalled()
    expect(result).toBeInstanceOf(Blob)
    vi.restoreAllMocks()
  })

  it('exportPdfBlob renders each page via renderProcessedCanvas and reports progress', async () => {
    const canvas = makeCanvas(300, 400)
    const jpg = new Blob(['jpg'], { type: 'image/jpeg' })
    renderProcessedCanvasMock.mockResolvedValue(canvas)
    canvasToBlobMock.mockResolvedValue(jpg)
    ;(jpg as any).arrayBuffer = async () => new Uint8Array([1, 2, 3]).buffer

    const { exportPdfBlob } = await import('./export.service')
    const onProgress = vi.fn()
    const image = makeImage()
    const draft = makeDraft()
    const result = await exportPdfBlob([{ image, draft, processed: undefined }], { pageSize: 'a4', orientation: 'portrait', marginMm: 10 }, onProgress)

    expect(renderProcessedCanvasMock).toHaveBeenCalledWith(image.blob, draft.corners, expect.any(Object))
    expect(onProgress).toHaveBeenCalledWith(1, 1)
    expect(result.type).toBe('application/pdf')
    expect(result.size).toBeGreaterThan(0)
  })
})
