import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { cameraErrorMessageKey, originalImageFromBlob } from './captureImage'

describe('cameraErrorMessageKey', () => {
  it('maps permission and not found errors', () => {
    expect(cameraErrorMessageKey({ name: 'NotAllowedError' })).toBe('camera.error.permissionDenied')
    expect(cameraErrorMessageKey({ name: 'NotFoundError' })).toBe('camera.error.notFound')
    expect(cameraErrorMessageKey({ name: 'OverconstrainedError' })).toBe('camera.error.notFound')
    expect(cameraErrorMessageKey({ name: 'InvalidImageError' })).toBe('camera.error.invalidImage')
    expect(cameraErrorMessageKey({ name: 'InsecureContextError' })).toBe('camera.error.insecureContext')
    expect(cameraErrorMessageKey({ name: 'UnsupportedError' })).toBe('camera.error.unsupported')
    expect(cameraErrorMessageKey(new Error('x'))).toBe('camera.error.generic')
  })
})

describe('originalImageFromBlob', () => {
  beforeEach(() => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test')
  })
  afterEach(() => vi.restoreAllMocks())

  it('creates an original image record with dimensions', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 640, height: 480, close: vi.fn() })))
    const blob = new Blob(['abc'], { type: 'image/jpeg' })
    const img = await originalImageFromBlob(blob, 'import', 'photo.jpg')
    expect(img.source).toBe('import')
    expect(img.name).toBe('photo.jpg')
    expect(img.mimeType).toBe('image/jpeg')
    expect(img.width).toBe(640)
    expect(img.height).toBe(480)
    expect(img.objectUrl).toBe('blob:test')
    expect(img.id).toBeTruthy()
  })

  it('rejects decode failure without leaking object URL', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('decode') }))
    const blob = new Blob(['bad'], { type: 'image/jpeg' })
    await expect(originalImageFromBlob(blob, 'import', 'bad.jpg')).rejects.toMatchObject({ name: 'InvalidImageError' })
    expect(revoke).toHaveBeenCalledWith('blob:test')
  })

  it('throws Error instance for invalid image (F-14)', async () => {
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('decode') }))
    const blob = new Blob(['bad'], { type: 'image/jpeg' })
    await expect(originalImageFromBlob(blob, 'import', 'bad.jpg')).rejects.toBeInstanceOf(Error)
  })
})
