import { afterEach, describe, expect, it, vi } from 'vitest'
import { acquireCameraStream, captureFromVideo, setTorch } from './camera.service'

class FakeMediaStream {
  private tracks: any[]
  constructor(tracks: any[] = []) { this.tracks = tracks }
  getVideoTracks() { return this.tracks }
}

describe('camera.service (safety net)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('setTorch throws UnsupportedError when track cannot apply constraints', async () => {
    const stream = { getVideoTracks: () => [{}] } as unknown as MediaStream
    await expect(setTorch(stream, true)).rejects.toMatchObject({ name: 'UnsupportedError' })
  })

  it('captureFromVideo throws UnsupportedError when there is no active stream', async () => {
    vi.stubGlobal('MediaStream', FakeMediaStream as any)
    const video = { srcObject: null } as unknown as HTMLVideoElement
    await expect(captureFromVideo(video)).rejects.toMatchObject({ name: 'UnsupportedError' })
  })

  it('captureFromVideo throws UnsupportedError when video frame is not ready', async () => {
    vi.stubGlobal('MediaStream', FakeMediaStream as any)
    const track = { getSettings: () => ({}) }
    const stream = new FakeMediaStream([track]) as unknown as MediaStream
    const video = { srcObject: stream, videoWidth: 0, videoHeight: 0 } as unknown as HTMLVideoElement
    await expect(captureFromVideo(video)).rejects.toMatchObject({ name: 'UnsupportedError' })
  })

  it('setTorch/capture errors preserve name and message (F-14 consistency)', async () => {
    const stream = { getVideoTracks: () => [{}] } as unknown as MediaStream
    const err = await setTorch(stream, true).catch((e) => e)
    expect(err).toMatchObject({ name: 'UnsupportedError', message: 'Torch not supported' })
  })

  it('acquireCameraStream requests media without needing a video element', async () => {
    const track = { label: 'Back Camera', stop: vi.fn() }
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream
    const getUserMedia = vi.fn(async () => stream)
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })

    const result = await acquireCameraStream()

    expect(getUserMedia).toHaveBeenCalledTimes(1)
    expect(result).toBe(stream)
  })
})
