import { Show, createEffect, createSignal, onMount, type JSX } from 'solid-js'
import { t } from '../../i18n/index'
import type { OriginalImage } from '../../models/image'
import type { Quad } from '../detection/types'
import { defaultProcessingSettings, type EnhancementMode, type ProcessingSettings } from './types'
import { warpPerspectivePure } from '../../services/warpPerspectivePure'
import { processingStore } from './processingStore'
import { applyFilters, canvasToJpegBlob, cornersKey, renderThumbnailBlob, EXPORT_JPEG_QUALITY } from '../../services/renderProcessed'

type WarpedImage = { width: number; height: number; data: Uint8ClampedArray }
const warpedCache = new Map<string, WarpedImage>()

function warpCacheKey(imageId: string, corners: Quad): string {
  return `${imageId}:${cornersKey(corners)}`
}

function getCachedWarp(imageId: string, corners: Quad): WarpedImage | undefined {
  return warpedCache.get(warpCacheKey(imageId, corners))
}

function setCachedWarp(imageId: string, corners: Quad, warped: WarpedImage): void {
  // Invalidate old entries for same image (corners changed).
  for (const key of warpedCache.keys()) {
    if (key.startsWith(`${imageId}:`) && key !== warpCacheKey(imageId, corners)) warpedCache.delete(key)
  }
  warpedCache.set(warpCacheKey(imageId, corners), warped)
}

interface Props {
  image: OriginalImage
  corners: Quad
  onBack?: () => void
  onDone: () => void | Promise<void>
  showActions?: boolean
  registerSaveAction?: (fn: () => Promise<boolean>) => void
  bare?: boolean
  initialSettings?: ProcessingSettings
}

export default function ProcessingEditor(props: Props): JSX.Element {
  const [canvasEl, setCanvasEl] = createSignal<HTMLCanvasElement | undefined>()
  const [loading, setLoading] = createSignal(true)
  const [error, setError] = createSignal<string | null>(null)
  const [warped, setWarped] = createSignal<{ width: number; height: number; data: Uint8ClampedArray } | null>(null)
  const existing = processingStore.getPage(props.image.id)
  const [settings, setSettings] = createSignal<ProcessingSettings>(existing?.settings ?? props.initialSettings ?? { ...defaultProcessingSettings })

  onMount(async () => {
    try {
      const cached = getCachedWarp(props.image.id, props.corners)
      if (cached) {
        setWarped(cached)
        setLoading(false)
        return
      }
      const result = await warpPerspectivePure(props.image.blob, props.corners)
      const warpedResult: WarpedImage = { width: result.width, height: result.height, data: result.data }
      setCachedWarp(props.image.id, props.corners, warpedResult)
      setWarped(warpedResult)
      setLoading(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Warp failed')
      setLoading(false)
    }
  })

  function renderPreview(): void {
    const w = warped()
    const canvas = canvasEl()
    if (!w || !canvas) return
    const s = settings()
    // draw base warped image
    const base = document.createElement('canvas')
    base.width = w.width
    base.height = w.height
    const bctx = base.getContext('2d')
    if (!bctx) return
    const imgData = new ImageData(new Uint8ClampedArray(w.data), w.width, w.height)
    bctx.putImageData(imgData, 0, 0)

    // rotation
    const rot = s.rotation
    const swap = rot === 90 || rot === 270
    canvas.width = swap ? w.height : w.width
    canvas.height = swap ? w.width : w.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.save()
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.rotate((rot * Math.PI) / 180)
    ctx.drawImage(base, -w.width / 2, -w.height / 2)
    ctx.restore()

    applyFilters(ctx, canvas.width, canvas.height, s)
  }

  createEffect(() => {
    // track deps
    warped()
    settings()
    canvasEl()
    renderPreview()
  })

  function updateSettings(patch: Partial<ProcessingSettings>): void {
    setSettings((prev) => ({ ...prev, ...patch }))
  }

  function reset(): void {
    setSettings({ ...defaultProcessingSettings })
  }

  async function save(): Promise<boolean> {
    const w = warped()
    const canvas = canvasEl()
    if (!w) return false
    const processedBlob = canvas ? await canvasToJpegBlob(canvas, EXPORT_JPEG_QUALITY) : undefined
    const thumbnailBlob = canvas ? await renderThumbnailBlob(canvas) : undefined
    processingStore.setPage({
      imageId: props.image.id,
      corners: props.corners,
      sourceWidth: props.image.width,
      sourceHeight: props.image.height,
      settings: settings(),
      processedBlob,
      thumbnailBlob,
      previewBlob: processedBlob,
    })
    return true
  }

  async function handleDone(): Promise<void> {
    if (!(await save())) return
    await props.onDone()
  }

  props.registerSaveAction?.(save)

  const modes: EnhancementMode[] = ['original', 'grayscale', 'bw', 'enhanced']

  const wrapClass = () => props.bare ? 'flex min-h-0 flex-1 flex-col' : 'card border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900'
  return (
    <div class={wrapClass()}>
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-lg font-semibold">{t('processing.title')}</h2>
        <Show when={props.showActions !== false}>
          <button type="button" class="btn btn-ghost btn-sm" onClick={() => props.onBack?.()}>{t('processing.back')}</button>
        </Show>
      </div>

      <Show when={loading()}>
        <p class="mt-4 text-sm text-neutral-600 dark:text-neutral-400">{t('processing.loading')}</p>
      </Show>
      <Show when={error()}>
        <p role="alert" class="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error()}</p>
      </Show>

      <Show when={warped()}>
        <div class="mt-4 min-h-0 flex-1 overflow-hidden rounded-lg bg-neutral-950 flex items-center justify-center">
          <canvas ref={setCanvasEl} class="block max-h-full w-auto max-w-full object-contain" />
        </div>

        <div class="mt-4 shrink-0 grid gap-4 md:grid-cols-2">
          <div class="space-y-3">
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn btn-ghost btn-sm" onClick={reset}>{t('processing.reset')}</button>
            </div>

            <label class="block text-sm">
              <span class="mb-1 block font-medium">{t('processing.enhancement')}</span>
              <select class="select select-bordered w-full" value={settings().enhancement} onChange={(e) => updateSettings({ enhancement: e.currentTarget.value as EnhancementMode })}>
                {modes.map((m) => <option value={m}>{t(`processing.mode.${m}`)}</option>)}
              </select>
            </label>
          </div>

          <div class="space-y-3">
            <label class="block text-sm">
              <span class="mb-1 block font-medium">{t('processing.brightness')}: {settings().brightness}</span>
              <input type="range" min="-100" max="100" value={settings().brightness} class="range range-sm w-full" onInput={(e) => updateSettings({ brightness: Number(e.currentTarget.value) })} />
            </label>
            <label class="block text-sm">
              <span class="mb-1 block font-medium">{t('processing.contrast')}: {settings().contrast}</span>
              <input type="range" min="-100" max="100" value={settings().contrast} class="range range-sm w-full" onInput={(e) => updateSettings({ contrast: Number(e.currentTarget.value) })} />
            </label>
          </div>
        </div>

        <Show when={props.showActions !== false}>
          <div class="mt-4 flex gap-2">
            <button type="button" class="btn btn-primary" onClick={handleDone}>{t('processing.done')}</button>
            <button type="button" class="btn btn-outline" onClick={() => props.onBack?.()}>{t('processing.readjust')}</button>
          </div>
        </Show>
      </Show>
    </div>
  )
}
