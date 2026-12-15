import { createSignal } from 'solid-js'
import { captureFromVideo, getTorchCapability, listVideoDevices, setTorch, startCamera, stopCamera } from '../../services/camera.service'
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
    let video = opts.getVideoRef()
    for (let i = 0; i < 10 && !video; i++) {
      await new Promise((r) => setTimeout(r, 30))
      video = opts.getVideoRef()
    }
    if (!video) return
    if (cameraStatus() === 'starting') return
    setCameraError(null)
    setCameraStatus('starting')
    try {
      stopCamera(stream())
      const next = await startCamera(video, deviceId)
      setStream(next)
      setCameraStatus('active')
      setCanTorch(getTorchCapability(next))
      setTorchOn(false)
      setDevices(await listVideoDevices())
    } catch (err) {
      stopCurrentCamera()
      setCameraError(opts.t(cameraErrorMessageKey(err)))
    }
  }

  async function choosePhoto() {
    setCaptureMode('camera')
    queueMicrotask(() => void startCameraFlow())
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
