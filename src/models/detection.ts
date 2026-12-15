export type Point = { x: number; y: number }

export type Quad = [Point, Point, Point, Point]

export type DetectionStatus = 'detected' | 'not-found' | 'error'

export interface DetectionResult {
  status: DetectionStatus
  corners: Quad | null
  confidence: number
  width: number
  height: number
  message?: string
}

export interface PageDraft {
  imageId: string
  corners: Quad
  detection: DetectionResult | null
  source: 'detected' | 'manual'
}
