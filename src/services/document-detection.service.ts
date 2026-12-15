import type { DetectionResult } from '../models/detection'

type WorkerResult =
  | { type: 'result'; id: string; result: DetectionResult }
  | { type: 'error'; id: string; error: string }
  | { type: 'ready'; id: string }

let worker: Worker | null = null
let nextId = 0
const pending = new Map<string, (value: any) => void>()
const warmupPending = new Map<string, (ok: boolean) => void>()
let warmed = false

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../workers/document-detection.worker.ts', import.meta.url), {
    type: 'module',
  })
  worker.onmessage = (event: MessageEvent<WorkerResult>) => {
    const data = event.data
    if (!data) return
    if (data.type === 'ready') {
      const done = warmupPending.get(data.id)
      if (done) { warmupPending.delete(data.id); warmed = true; done(true) }
      return
    }
    if (data.type === 'error') {
      const warm = warmupPending.get(data.id)
      if (warm) { warmupPending.delete(data.id); warm(false); return }
    }
    if (data.type !== 'result' && data.type !== 'error') return
    const resolve = pending.get(data.id)
    if (!resolve) return
    pending.delete(data.id)
    resolve(data)
  }
  worker.onerror = (event) => {
    const message = event.message || 'Detection worker failed'
    for (const [id, resolve] of pending) {
      resolve({ type: 'error', id, error: message })
      pending.delete(id)
    }
    for (const [id, done] of warmupPending) {
      done(false)
      warmupPending.delete(id)
    }
  }
  return worker
}

function rejectAll(message: string): void {
  for (const [id, resolve] of pending) {
    resolve({ type: 'error', id, error: message })
    pending.delete(id)
  }
}

export function cancelDetection(): void {
  if (worker) {
    worker.terminate()
    worker = null
  }
  warmed = false
  for (const [id, done] of warmupPending) {
    done(false)
    warmupPending.delete(id)
  }
  rejectAll('Detection cancelled')
}

export function preloadDetection(): void {
  if (warmed || worker) return
  if (typeof Worker === 'undefined') return
  const w = getWorker()
  const id = `warmup-${Date.now()}-${nextId++}`
  warmupPending.set(id, () => {})
  try {
    w.postMessage({ type: 'warmup', id })
  } catch {
    warmupPending.delete(id)
  }
}

export async function detectDocument(imageBlob: Blob, timeoutMs = 120000): Promise<DetectionResult> {
  if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') {
    return { status: 'error', corners: null, confidence: 0, width: 0, height: 0, message: 'Detection not supported' }
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(imageBlob)
  } catch {
    return { status: 'error', corners: null, confidence: 0, width: 0, height: 0, message: 'Invalid image' }
  }

  const id = `detect-${Date.now()}-${nextId++}`
  const w = getWorker()
  const width = bitmap.width
  const height = bitmap.height

  return new Promise<DetectionResult>((resolve) => {
    const timeout = setTimeout(() => {
      if (!pending.has(id)) return
      pending.delete(id)
      // Do not terminate worker here: it may still be loading OpenCV.
      resolve({ status: 'error', corners: null, confidence: 0, width, height, message: 'Detection timed out' })
    }, timeoutMs)

    pending.set(id, (data: WorkerResult) => {
      clearTimeout(timeout)
      if (data.type === 'result') resolve(data.result)
      else resolve({ status: 'error', corners: null, confidence: 0, width, height, message: (data as any).error || 'Detection failed' })
    })
    try {
      w.postMessage({ type: 'detect', id, bitmap }, [bitmap])
    } catch (err) {
      clearTimeout(timeout)
      pending.delete(id)
      try { bitmap.close() } catch { /* ignore */ }
      const message = err instanceof Error ? err.message : 'Detection failed'
      resolve({ status: 'error', corners: null, confidence: 0, width, height, message })
    }
  })
}

