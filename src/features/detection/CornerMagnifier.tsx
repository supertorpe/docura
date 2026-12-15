import { createEffect, onCleanup, type JSX } from 'solid-js'
import type { Point } from './types'

interface Props {
  imageUrl: string
  imageWidth: number
  imageHeight: number
  point: Point
  visible: boolean
  zoom?: number
  size?: number
}

export default function CornerMagnifier(props: Props): JSX.Element {
  let canvasRef: HTMLCanvasElement | undefined
  let img: HTMLImageElement | undefined
  let loadedUrl = ''
  let lastSize = 0
  let lastDpr = 0

  function ensureImage(url: string): HTMLImageElement | Promise<HTMLImageElement> {
    if (img && loadedUrl === url && img.complete && img.naturalWidth > 0) return img
    loadedUrl = url
    const next = new Image()
    img = next
    return new Promise((resolve, reject) => {
      next.onload = () => resolve(next)
      next.onerror = () => reject(new Error('magnifier image load failed'))
      next.src = url
    })
  }

  function draw(): void {
    const canvas = canvasRef
    const image = img
    if (!canvas || !image || !image.complete || image.naturalWidth === 0) return
    const size = props.size ?? 140
    const zoom = props.zoom ?? 2.5
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(size * dpr)
    const h = Math.round(size * dpr)
    if (lastSize !== size || lastDpr !== dpr || canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      canvas.style.width = `${size}px`
      canvas.style.height = `${size}px`
      lastSize = size
      lastDpr = dpr
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size, size)

    const srcW = size / zoom
    const srcH = size / zoom
    const sx = props.point.x - srcW / 2
    const sy = props.point.y - srcH / 2

    ctx.fillStyle = '#111'
    ctx.fillRect(0, 0, size, size)

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, sx, sy, srcW, srcH, 0, 0, size, size)

    const mid = size / 2
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(mid, 0)
    ctx.lineTo(mid, size)
    ctx.moveTo(0, mid)
    ctx.lineTo(size, mid)
    ctx.stroke()

    ctx.strokeStyle = '#22c55e'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(mid, mid, 6, 0, Math.PI * 2)
    ctx.stroke()

    ctx.strokeStyle = 'rgba(255,255,255,0.8)'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, size - 2, size - 2)
  }

  createEffect(() => {
    const visible = props.visible
    const url = props.imageUrl
    // track point
    props.point.x
    props.point.y
    if (!visible) return
    const result = ensureImage(url)
    if (result instanceof Promise) {
      void result.then(() => draw()).catch(() => {})
    } else {
      draw()
    }
  })

  onCleanup(() => {
    img = undefined
  })

  return (
    <canvas
      ref={canvasRef}
      class="pointer-events-none rounded-full border-2 border-white shadow-lg"
      style={{ display: props.visible ? 'block' : 'none' }}
      aria-hidden="true"
    />
  )
}
