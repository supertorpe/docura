async function waitForVideo(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) return
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(namedError('TimeoutError', 'Video did not start')), 5000)
    const done = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        clearTimeout(timeout)
        video.removeEventListener('loadedmetadata', onMeta)
        video.removeEventListener('canplay', onMeta)
        resolve()
      }
    }
    const onMeta = () => done()
    video.addEventListener('loadedmetadata', onMeta)
    video.addEventListener('canplay', onMeta)
    done()
  })
}

function isBadRearCameraLabel(label: string): boolean {
  const l = label.toLowerCase()
  return /virtual|depth|infrared|ir camera|tof/.test(l)
}

function namedError(name: string, message: string): Error {
  const err = new Error(message)
  err.name = name
  return err
}

export async function acquireCameraStream(deviceId?: string): Promise<MediaStream> {
  if (!window.isSecureContext) {
    throw namedError('InsecureContextError', 'Camera requires HTTPS or localhost')
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw namedError('UnsupportedError', 'Camera API not supported')
  }

  const attempts: MediaStreamConstraints[] = deviceId
    ? [
        { video: { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
        { video: { deviceId: { exact: deviceId } }, audio: false },
      ]
    : [
        { video: { facingMode: { exact: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
        { video: { facingMode: { ideal: 'environment' } }, audio: false },
        { video: true, audio: false },
      ]

  let lastErr: unknown
  for (const constraints of attempts) {
    let stream: MediaStream | null = null
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints)
      const track = stream.getVideoTracks()[0]
      const label = track?.label || ''
      // Avoid depth/virtual cameras that can produce black preview on some phones.
      if (!deviceId && isBadRearCameraLabel(label)) {
        stopCamera(stream)
        stream = null
        continue
      }
      return stream
    } catch (err) {
      lastErr = err
      if (stream) stopCamera(stream)
    }
  }

  if (lastErr instanceof Error) throw lastErr
  if (lastErr && typeof lastErr === 'object' && 'name' in (lastErr as any)) throw lastErr
  throw namedError('UnsupportedError', 'Camera not supported')
}

export async function attachStreamToVideo(video: HTMLVideoElement, stream: MediaStream): Promise<void> {
  video.srcObject = stream
  video.muted = true
  video.setAttribute('playsinline', '')
  await video.play()
  await waitForVideo(video)
}

export async function startCamera(video: HTMLVideoElement, deviceId?: string): Promise<MediaStream> {
  const stream = await acquireCameraStream(deviceId)
  try {
    await attachStreamToVideo(video, stream)
    return stream
  } catch (err) {
    stopCamera(stream)
    if (video.srcObject === stream) video.srcObject = null
    throw err
  }
}

export function stopCamera(stream: MediaStream | null): void {
  if (!stream) return
  for (const track of stream.getTracks()) track.stop()
}

export async function listVideoDevices(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return []
  const devices = await navigator.mediaDevices.enumerateDevices()
  return devices.filter((device) => device.kind === 'videoinput')
}

export function getTorchCapability(stream: MediaStream): boolean {
  const track = stream.getVideoTracks()[0] as (MediaStreamTrack & {
    getCapabilities?: () => Record<string, unknown>
  }) | undefined
  if (!track?.getCapabilities) return false
  const caps = track.getCapabilities()
  return Boolean((caps as { torch?: unknown }).torch)
}

export async function setTorch(stream: MediaStream, on: boolean): Promise<void> {
  const track = stream.getVideoTracks()[0] as (MediaStreamTrack & {
    applyConstraints?: (constraints: MediaTrackConstraints) => Promise<void>
  }) | undefined
  if (!track?.applyConstraints) {
    throw namedError('UnsupportedError', 'Torch not supported')
  }
  await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
}

export async function captureFromVideo(
  video: HTMLVideoElement,
): Promise<{ blob: Blob; width: number; height: number; mimeType: string }> {
  const stream = video.srcObject
  if (!(stream instanceof MediaStream)) {
    throw namedError('UnsupportedError', 'No active camera stream')
  }

  const track = stream.getVideoTracks()[0] as (MediaStreamTrack & {
    getSettings?: () => MediaTrackSettings
  }) | undefined

  const ImageCaptureCtor = (globalThis as unknown as { ImageCapture?: new (t: MediaStreamTrack) => { takePhoto: () => Promise<Blob> } }).ImageCapture
  if (track && ImageCaptureCtor) {
    try {
      const imageCapture = new ImageCaptureCtor(track)
      const blob = await imageCapture.takePhoto()
      const bitmap = await createImageBitmap(blob)
      const result = { blob, width: bitmap.width, height: bitmap.height, mimeType: blob.type || 'image/jpeg' }
      bitmap.close()
      return result
    } catch {
      // Fall back to canvas capture below.
    }
  }

  const width = video.videoWidth
  const height = video.videoHeight
  if (!width || !height) {
    throw namedError('UnsupportedError', 'Video frame not ready')
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw namedError('UnsupportedError', 'Canvas not supported')
  ctx.drawImage(video, 0, 0, width, height)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95))
  if (!blob) throw namedError('UnsupportedError', 'Capture failed')
  return { blob, width, height, mimeType: blob.type || 'image/jpeg' }
}
