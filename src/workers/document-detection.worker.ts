/// <reference lib="webworker" />

import { Scanner } from 'scanic'
import type { DetectionResult, Quad } from '../models/detection'

declare const self: DedicatedWorkerGlobalScope

type DetectRequest = { type: 'detect'; id: string; bitmap: ImageBitmap }
type WarmupRequest = { type: 'warmup'; id: string }
type WorkerRequest = DetectRequest | WarmupRequest

type DetectResponse =
  | { type: 'result'; id: string; result: DetectionResult }
  | { type: 'error'; id: string; error: string }
  | { type: 'ready'; id: string }

let scannerPromise: Promise<Scanner> | null = null

async function getScanner(): Promise<Scanner> {
  if (!scannerPromise) {
    scannerPromise = (async () => {
      const scanner = new Scanner({ mode: 'detect', maxProcessingDimension: 1200 })
      await scanner.initialize()
      return scanner
    })()
  }
  return scannerPromise
}

function toQuad(corners: { topLeft: {x:number;y:number}; topRight:{x:number;y:number}; bottomRight:{x:number;y:number}; bottomLeft:{x:number;y:number} }): Quad {
  return [corners.topLeft, corners.topRight, corners.bottomRight, corners.bottomLeft]
}

async function handleDetect(request: DetectRequest): Promise<DetectResponse> {
  const { id, bitmap } = request
  try {
    const scanner = await getScanner()
    const width = bitmap.width
    const height = bitmap.height
    const result = await scanner.scan(bitmap, { mode: 'detect' })
    try { bitmap.close() } catch { /* ignore */ }

    if (result.success && result.corners) {
      return {
        type: 'result',
        id,
        result: {
          status: 'detected',
          corners: toQuad(result.corners),
          confidence: typeof result.confidence === 'number' ? result.confidence : 1,
          width,
          height,
        },
      }
    }

    return {
      type: 'result',
      id,
      result: {
        status: 'not-found',
        corners: null,
        confidence: typeof result.confidence === 'number' ? result.confidence : 0,
        width,
        height,
        message: result.message,
      },
    }
  } catch (err) {
    try { bitmap.close() } catch { /* ignore */ }
    const message = err instanceof Error ? err.message : 'Detection failed'
    return { type: 'error', id, error: message }
  }
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const data = event.data
  if (!data) return
  if (data.type === 'warmup') {
    try {
      await getScanner()
      self.postMessage({ type: 'ready', id: data.id })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Scanner failed to load'
      self.postMessage({ type: 'error', id: data.id, error: message })
    }
    return
  }
  if (data.type === 'detect') {
    const response = await handleDetect(data)
    self.postMessage(response)
  }
}
