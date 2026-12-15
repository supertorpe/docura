export type CaptureSource = 'camera' | 'import'

export interface OriginalImage {
  id: string
  blob: Blob
  mimeType: string
  width: number
  height: number
  name: string
  source: CaptureSource
  createdAt: number
  objectUrl: string
}
