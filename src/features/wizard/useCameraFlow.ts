import { createSignal } from 'solid-js'
import { attachStreamToVideo, captureFromVideo, getTorchCapability, listVideoDevices, setTorch, acquireCameraStream, stopCamera } from '../../services/camera.service'
import { cameraErrorMessageKey, originalImageFromBlob } from '../capture/captureImage'
import type { OriginalImage } from '../../models/image'

export type CaptureMode = 'choose' | 'camera' | 'import'

export function createCameraFlow(opts: {
  getVideoRef: () => HTMLVideoElement | undefined
  t: (key: string) => string
  persistImage: (image: OriginalImage) => Promise<void>
  onImageReady: (image: OriginalImage) => void
}) {
  const [cameraStatus, setCameraStatus] = createSignal<'idle' | 'starting' | 'active' | 'capturing'>('idle')
  const [cameraError, setCameraError] = createSignal<string | null>(null)
  const [stream, setStream] = createSignal<MediaStream | null>(null)
  const [devices, setDevices] = createSignal<MediaDeviceInfo[]>([])
  const [canTorch, setCanTorch] = createSignal(false)
  const [torchOn, setTorchOn] = createSignal(false)
  const [captureMode, setCaptureMode] = createSignal<CaptureMode>('choose')

  function stopCurrentCamera() {
    stopCamera(stream())
    setStream(null)
    setCameraStatus('idle')
    setCanTorch(false)
    setTorchOn(false)
    const video = opts.getVideoRef()
    if (video) video.srcObject = null
  }

  async function startCameraFlow(deviceId?: string) {
    if (cameraStatus() === 'starting') return
    setCameraError(null)
    setCameraStatus('starting')
    let next: MediaStream | null = null
    try {
      // Request the media stream before awaiting UI/video readiness so mobile
      // browsers treat it as part of the user gesture (Android may otherwise
      // deny camera access without prompting).
      next = await acquireCameraStream(deviceId)
      stopCamera(stream())

      let video = opts.getVideoRef()
      for (let i = 0; i < 10 && !video; i++) {
        await new Promise((r) => setTimeout(r, 30))
        video = opts.getVideoRef()
      }
      if (!video) {
        stopCamera(next)
        setCameraStatus('idle')
        return
      }

      await attachStreamToVideo(video, next)
      setStream(next)
      setCameraStatus('active')
      setCanTorch(getTorchCapability(next))
      setTorchOn(false)
      setDevices(await listVideoDevices())
    } catch (err) {
      if (next) stopCamera(next)
      stopCurrentCamera()
      setCameraError(opts.t(cameraErrorMessageKey(err)))
    }
  }

  async function choosePhoto() {
    setCaptureMode('camera')
    await startCameraFlow()
  }

  async function handleCapturePhoto() {
    const s = stream()
    const video = opts.getVideoRef()
    if (!video || !s || cameraStatus() !== 'active') return
    setCameraError(null)
    setCameraStatus('capturing')
    try {
      const shot = await captureFromVideo(video)
      const image = await originalImageFromBlob(shot.blob, 'camera', `capture-${Date.now()}.jpg`)
      await opts.persistImage(image)
      opts.onImageReady(image)
      stopCurrentCamera()
      setCaptureMode('choose')
    } catch (err) {
      setCameraStatus('active')
      setCameraError(opts.t(cameraErrorMessageKey(err)))
    }
  }

  async function handleSwitchCamera() {
    const list = devices()
    if (list.length < 2) return
    const current = stream()?.getVideoTracks()[0]?.getSettings().deviceId
    const idx = list.findIndex((d) => d.deviceId === current)
    const next = list[(idx + 1) % list.length]
    await startCameraFlow(next?.deviceId)
  }

  async function handleTorch() {
    const s = stream()
    if (!s || !canTorch()) return
    const next = !torchOn()
    try {
      await setTorch(s, next)
      setTorchOn(next)
    } catch (err) {
      setCameraError(opts.t(cameraErrorMessageKey(err)))
    }
  }

  return {
    cameraStatus, cameraError, stream, devices, canTorch, torchOn, captureMode,
    setCaptureMode, setCameraError,
    stopCurrentCamera, startCameraFlow, choosePhoto, handleCapturePhoto, handleSwitchCamera, handleTorch,
  }
}
