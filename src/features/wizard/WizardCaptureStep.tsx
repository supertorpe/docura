import { Show, type JSX } from 'solid-js'
import { t } from '../../i18n/index'
import { Camera, Flashlight, FlashlightOff, FolderOpen, RefreshCcw, X } from '../../components/icons'
import type { CaptureMode } from './useCameraFlow'

type Props = {
  captureMode: () => CaptureMode
  setCaptureMode: (mode: CaptureMode) => void
  choosePhoto: () => void | Promise<void>
  chooseImport: () => void
  handleImportFile: (event: Event) => void | Promise<void>
  videoRef: (el: HTMLVideoElement) => void
  cameraStatus: () => 'idle' | 'starting' | 'active' | 'capturing'
  cameraError: () => string | null
  stream: () => MediaStream | null
  devices: () => MediaDeviceInfo[]
  canTorch: () => boolean
  torchOn: () => boolean
  handleCapturePhoto: () => void | Promise<void>
  handleSwitchCamera: () => void | Promise<void>
  handleTorch: () => void | Promise<void>
  stopCurrentCamera: () => void
  fileInputRef: (el: HTMLInputElement) => void
}

export default function WizardCaptureStep(props: Props): JSX.Element {
  return (
    <div class={`mx-auto max-w-4xl ${props.captureMode() === 'camera' ? 'flex min-h-0 flex-1 flex-col' : 'space-y-4'}`}>
      <Show when={props.captureMode() === 'choose'}>
        <div class="grid gap-4 sm:grid-cols-2">
          <button type="button" class="flex min-h-[220px] flex-col items-center justify-center gap-4 rounded-[20px] border border-[#e2e2e7] bg-[#f4f4f4] p-8 text-[#191c1f] hover:bg-[#ebebeb] dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a] dark:text-white dark:hover:bg-[#1f2226]" onClick={() => void props.choosePhoto()}>
            <Camera class="size-10" />
            <span class="text-[20px] font-medium">{t('wizard.photo')}</span>
          </button>
          <button type="button" class="flex min-h-[220px] flex-col items-center justify-center gap-4 rounded-[20px] border border-[#e2e2e7] bg-[#f4f4f4] p-8 text-[#191c1f] hover:bg-[#ebebeb] dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a] dark:text-white dark:hover:bg-[#1f2226]" onClick={props.chooseImport}>
            <FolderOpen class="size-10" />
            <span class="text-[20px] font-medium">{t('wizard.import')}</span>
          </button>
        </div>
        <input ref={props.fileInputRef} class="sr-only" type="file" accept="image/*" multiple aria-label={t('wizard.import')} onChange={(e) => void props.handleImportFile(e)} />
      </Show>

      <Show when={props.captureMode() === 'camera'}>
        <div class="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[20px] bg-neutral-950">
          <video ref={props.videoRef} class="h-full w-full object-contain" autoplay muted playsinline />
        </div>
        <div class="mt-3 flex shrink-0 flex-wrap justify-center gap-2">
          <button type="button" class="btn btn-primary inline-flex h-12 w-12 items-center justify-center p-0" onClick={() => void props.handleCapturePhoto()} disabled={props.cameraStatus() !== 'active'} aria-label={t('camera.capture')} title={t('camera.capture')}><Camera class="size-5" /></button>
          <button type="button" class="btn btn-outline inline-flex h-12 w-12 items-center justify-center p-0" onClick={() => { props.stopCurrentCamera(); props.setCaptureMode('choose') }} aria-label={t('camera.stop')} title={t('camera.stop')}><X class="size-5" /></button>
          <Show when={props.devices().length > 1 && !!props.stream()}><button type="button" class="btn btn-outline inline-flex h-12 w-12 items-center justify-center p-0" onClick={() => void props.handleSwitchCamera()} aria-label={t('camera.switch')} title={t('camera.switch')}><RefreshCcw class="size-5" /></button></Show>
          <Show when={props.canTorch() && !!props.stream()}><button type="button" class="btn btn-outline inline-flex h-12 w-12 items-center justify-center p-0" onClick={() => void props.handleTorch()} aria-label={props.torchOn() ? t('camera.torchOff') : t('camera.torchOn')} title={props.torchOn() ? t('camera.torchOff') : t('camera.torchOn')}>
            <Show when={props.torchOn()} fallback={<Flashlight class="size-5" />}><FlashlightOff class="size-5" /></Show>
          </button></Show>
        </div>
      </Show>

      <Show when={props.cameraError()}><p role="alert" class="rounded-md bg-red-50 p-3 text-sm text-red-700">{props.cameraError()}</p></Show>
    </div>
  )
}
