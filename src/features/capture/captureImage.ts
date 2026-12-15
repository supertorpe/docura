import type { CaptureSource, OriginalImage } from '../../models/image'

export function cameraErrorMessageKey(error: unknown): string {
  const name = typeof error === 'object' && error !== null && 'name' in error
    ? String((error as { name?: unknown }).name)
    : ''

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'camera.error.permissionDenied'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'camera.error.notFound'
    case 'UnsupportedError':
      return 'camera.error.unsupported'
    case 'InsecureContextError':
      return 'camera.error.insecureContext'
    case 'InvalidImageError':
      return 'camera.error.invalidImage'
    default:
      return 'camera.error.generic'
  }
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `img_${Date.now()}_${Math.random().toString(16).slice(2)}`
}

async function readImageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob)
    const dimensions = { width: bitmap.width, height: bitmap.height }
    bitmap.close()
    return dimensions
  }

  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('decode'))
      image.src = url
    })
    return { width: img.naturalWidth, height: img.naturalHeight }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function originalImageFromBlob(
  blob: Blob,
  source: CaptureSource,
  name: string,
): Promise<OriginalImage> {
  const objectUrl = URL.createObjectURL(blob)
  try {
    const dimensions = await readImageDimensions(blob)
    return {
      id: createId(),
      blob,
      mimeType: blob.type || 'image/jpeg',
      width: dimensions.width,
      height: dimensions.height,
      name,
      source,
      createdAt: Date.now(),
      objectUrl,
    }
  } catch {
    URL.revokeObjectURL(objectUrl)
    const err = new Error('Invalid image')
    err.name = 'InvalidImageError'
    throw err
  }
}
