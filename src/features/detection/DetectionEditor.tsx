import { Show, createEffect, createSignal, on, onCleanup, onMount, type JSX } from 'solid-js'
import { t } from '../../i18n/index'
import type { OriginalImage } from '../../models/image'
import { detectDocument } from '../../services/document-detection.service'
import { clampPointToImage, defaultInsetQuad, isQuadValid } from './geometry'
import type { DetectionResult, PageDraft, Point, Quad } from './types'
import CornerMagnifier from './CornerMagnifier'
import { RotateCcw, RotateCw, WandSparkles } from '../../components/icons'
import { detectQualityHint, type QualityHint } from './quality'

interface Props {
  image: OriginalImage
  onClose?: () => void
  onAccept?: (draft: PageDraft) => void
  onRotate?: (direction: 'cw' | 'ccw') => void
  onRetake?: () => void
  initialCorners?: Quad | null
  onChange?: (state: { corners: Quad; valid: boolean; source: 'detected' | 'manual'; detection: DetectionResult | null }) => void
  showActions?: boolean
  bare?: boolean
  autoDetect?: boolean
}

type Phase = 'loading' | 'ready'

function clampQuadToImage(quad: Quad, width: number, height: number): Quad {
  return quad.map((p) => clampPointToImage(p, width, height)) as Quad
}

export default function DetectionEditor(props: Props): JSX.Element {
  let imgRef: HTMLImageElement | undefined
  let cancelled = false
  const [phase] = createSignal<Phase>('ready')
  const [detecting, setDetecting] = createSignal(true)
  const [message, setMessage] = createSignal<string | null>(t('detection.loading'))
  const [confidence, setConfidence] = createSignal<number | null>(null)
  const [quad, setQuad] = createSignal<Quad>(clampQuadToImage(props.initialCorners ?? defaultInsetQuad(props.image.width, props.image.height), props.image.width, props.image.height))
  const [source, setSource] = createSignal<'detected' | 'manual'>('manual')
  const [dragIndex, setDragIndex] = createSignal<number | null>(null)
  const [detection, setDetection] = createSignal<DetectionResult | null>(null)
  const [qualityHint, setQualityHint] = createSignal<QualityHint>(null)
  let lastImageId = props.image.id

  onCleanup(() => { cancelled = true; if (rafId !== null) cancelAnimationFrame(rafId) })

  createEffect(on([() => props.image, () => props.initialCorners], ([img, initial]) => {
    if (initial) {
      setQuad(clampQuadToImage(initial, img.width, img.height))
      emitChange()
      return
    }
    if (img.id !== lastImageId) {
      lastImageId = img.id
      setQuad(clampQuadToImage(defaultInsetQuad(img.width, img.height), img.width, img.height))
      emitChange()
    }
  }))

  function emitChange() {
    props.onChange?.({ corners: quad(), valid: valid(), source: source(), detection: detection() })
  }

  async function runDetection() {
    setDetecting(true)
    setMessage(t('detection.loading'))
    try {
      const result = await detectDocument(props.image.blob)
      if (cancelled) return
      setDetection(result)
      if (result.status === 'detected' && result.corners) {
        setQuad(clampQuadToImage(result.corners, props.image.width, props.image.height))
        setSource('detected')
        setConfidence(result.confidence)
        setMessage(null)
      } else if (result.status === 'not-found') {
        setConfidence(null)
        setMessage(t('detection.notFound'))
      } else {
        setConfidence(null)
        setMessage(result.message?.trim() || t('detection.error'))
      }
    } catch {
      if (cancelled) return
      setDetection({ status: 'error', corners: null, confidence: 0, width: props.image.width, height: props.image.height, message: 'Detection failed' })
      setConfidence(null)
      setMessage(t('detection.error'))
    } finally {
      if (!cancelled) {
        setDetecting(false)
        emitChange()
      }
    }
  }

  onMount(() => {
    const shouldAutoDetect = props.autoDetect ?? !props.initialCorners
    void detectQualityHint(props.image.blob).then((hint) => { if (!cancelled) setQualityHint(hint) }).catch(() => {})
    if (shouldAutoDetect) {
      void runDetection()
    } else {
      setDetecting(false)
      setMessage(null)
      emitChange()
    }
  })

  let dragRect: DOMRect | null = null
  let pendingPoint: Point | null = null
  let pendingIndex: number | null = null
  let rafId: number | null = null

  function flushDrag(): void {
    rafId = null
    const idx = pendingIndex
    const pt = pendingPoint
    if (idx === null || !pt) return
    pendingIndex = null
    pendingPoint = null
    setQuad((prev) => {
      const next = [...prev] as Quad
      next[idx] = pt
      return next
    })
    if (source() === 'detected') setSource('manual')
  }

  function pointFromClient(clientX: number, clientY: number): Point | null {
    const rect = dragRect ?? imgRef?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return null
    const x = ((clientX - rect.left) * props.image.width) / rect.width
    const y = ((clientY - rect.top) * props.image.height) / rect.height
    return clampPointToImage({ x, y }, props.image.width, props.image.height)
  }

  function handlePointerDown(index: number, e: PointerEvent): void {
    e.preventDefault()
    try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId) } catch {}
    dragRect = imgRef?.getBoundingClientRect() ?? null
    setDragIndex(index)
  }

  function handlePointerMove(e: PointerEvent): void {
    const idx = dragIndex()
    if (idx === null) return
    const pt = pointFromClient(e.clientX, e.clientY)
    if (!pt) return
    pendingIndex = idx
    pendingPoint = pt
    if (rafId === null) rafId = requestAnimationFrame(flushDrag)
  }

  function handlePointerUp(e: PointerEvent): void {
    if (dragIndex() === null) return
    try { (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId) } catch {}
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null }
    if (pendingIndex !== null && pendingPoint) {
      const idx = pendingIndex
      const pt = pendingPoint
      pendingIndex = null
      pendingPoint = null
      setQuad((prev) => { const next = [...prev] as Quad; next[idx] = pt; return next })
      if (source() === 'detected') setSource('manual')
    }
    dragRect = null
    setDragIndex(null)
    emitChange()
  }

  const valid = () => isQuadValid(quad(), props.image.width, props.image.height)

  function handleAccept(): void {
    const corners = quad()
    if (!isQuadValid(corners, props.image.width, props.image.height)) return
    props.onAccept?.({
      imageId: props.image.id,
      corners,
      detection: detection(),
      source: source(),
    })
  }

  const pointsAttr = () => quad().map((p) => `${p.x},${p.y}`).join(' ')

  const activePoint = () => {
    const idx = dragIndex()
    if (idx === null) return null
    return quad()[idx] ?? null
  }

  const magnifierStyle = (): JSX.CSSProperties => {
    const pt = activePoint()
    if (!pt || !imgRef) return { display: 'none' }
    const rect = imgRef.getBoundingClientRect()
    const x = (pt.x * rect.width) / props.image.width
    const y = (pt.y * rect.height) / props.image.height
    const size = 140
    const offset = 24
    let left = x + offset
    let top = y - size - offset
    if (left + size > rect.width) left = x - size - offset
    if (top < 0) top = y + offset
    return { position: 'absolute', left: `${left}px`, top: `${top}px`, width: `${size}px`, height: `${size}px`, 'z-index': 20 }
  }

  const wrapClass = () => props.bare ? '' : 'rounded-[20px] border border-[#e2e2e7] bg-white p-4 dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]'
  return (
    <div class={wrapClass()}>
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-lg font-semibold">{t('detection.title')}</h2>
        <div class="flex gap-2">
          <button type="button" class="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e2e2e7] text-[#191c1f] hover:bg-[#f4f4f4] dark:border-[rgba(255,255,255,0.12)] dark:text-white dark:hover:bg-black" onClick={() => void runDetection()} aria-label={t('detection.autoDetect')} title={t('detection.autoDetect')}>
            <WandSparkles class="size-5" />
          </button>
          <Show when={props.onRotate}>
            <button type="button" class="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e2e2e7] text-[#191c1f] hover:bg-[#f4f4f4] dark:border-[rgba(255,255,255,0.12)] dark:text-white dark:hover:bg-black" onClick={() => props.onRotate?.('ccw')} aria-label={t('processing.rotateLeft')} title={t('processing.rotateLeft')}>
              <RotateCcw class="size-5" />
            </button>
            <button type="button" class="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e2e2e7] text-[#191c1f] hover:bg-[#f4f4f4] dark:border-[rgba(255,255,255,0.12)] dark:text-white dark:hover:bg-black" onClick={() => props.onRotate?.('cw')} aria-label={t('processing.rotateRight')} title={t('processing.rotateRight')}>
              <RotateCw class="size-5" />
            </button>
          </Show>
        </div>
      </div>

      <Show when={detecting()}>
        <p class="mt-4 text-sm text-neutral-600 dark:text-neutral-400">{t('detection.loading')}</p>
      </Show>

      <div class="mt-4 flex justify-center overflow-hidden rounded-lg bg-neutral-950">
        <div class="relative select-none" style={{ "-webkit-touch-callout": "none" }} onContextMenu={(e) => e.preventDefault()}>
          <img ref={imgRef} src={props.image.objectUrl} alt={props.image.name} class="pointer-events-none block max-h-[56dvh] w-auto max-w-full select-none" draggable={false} />
          <Show when={phase() === 'ready'}>
            <svg
              class="absolute inset-0 h-full w-full touch-none"
              viewBox={`0 0 ${props.image.width} ${props.image.height}`}
              preserveAspectRatio="none"
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              <polygon
                points={pointsAttr()}
                fill="rgba(34,197,94,0.15)"
                stroke={valid() ? 'rgb(34,197,94)' : 'rgb(239,68,68)'}
                stroke-width={Math.max(2, props.image.width / 300)}
              />
              {quad().map((p, i) => (
                <g>
                  <circle cx={p.x} cy={p.y} r={Math.max(44, Math.round(props.image.width * 0.08))} fill="transparent" onPointerDown={[handlePointerDown, i] as any} class="cursor-move" />
                  <circle cx={p.x} cy={p.y} r={Math.max(10, props.image.width / 80)} fill={valid() ? 'rgb(34,197,94)' : 'rgb(239,68,68)'} stroke="white" stroke-width={Math.max(2, props.image.width / 400)} onPointerDown={[handlePointerDown, i] as any} class="cursor-move" />
                </g>
              ))}
            </svg>
            <Show when={activePoint()}>
              {(pt) => (
                <div style={magnifierStyle()}>
                  <CornerMagnifier imageUrl={props.image.objectUrl} imageWidth={props.image.width} imageHeight={props.image.height} point={pt()} visible={true} zoom={2.5} size={140} />
                </div>
              )}
            </Show>
          </Show>
        </div>
      </div>

      <Show when={confidence() !== null}>
        <p class="mt-3 text-sm text-neutral-600 dark:text-neutral-400">{t('detection.confidence')}: {Math.round((confidence() ?? 0) * 100)}%</p>
      </Show>
      <Show when={message() && !detecting()}>
        <p role="status" class="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">{message()}</p>
      </Show>
      <Show when={qualityHint() && !detecting()}>
        <p role="status" class="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          {qualityHint() === 'dark' ? t('detection.qualityDark') : t('detection.qualityBlurry')}
        </p>
      </Show>
      <Show when={phase() === 'ready' && !valid()}>
        <p role="alert" class="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{t('detection.invalid')}</p>
      </Show>
      <Show when={props.onRetake && !detecting()}>
        <div class="mt-3">
          <button type="button" class="btn btn-outline btn-sm" onClick={() => props.onRetake?.()}>{t('detection.retake')}</button>
        </div>
      </Show>

      <Show when={props.showActions}>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="btn btn-primary" onClick={handleAccept} disabled={phase() !== 'ready' || !valid()}>{t('detection.accept')}</button>
          <Show when={props.onClose}>
            <button type="button" class="btn btn-outline" onClick={props.onClose}>{t('detection.close')}</button>
          </Show>
        </div>
      </Show>
    </div>
  )
}
