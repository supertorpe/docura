import type { Quad } from './detection'

export type EnhancementMode = 'original' | 'grayscale' | 'bw' | 'enhanced'

export interface ProcessingSettings {
  rotation: 0 | 90 | 180 | 270
  enhancement: EnhancementMode
  brightness: number // -100..100
  contrast: number // -100..100
}

export interface ProcessedPage {
  imageId: string
  corners: Quad
  sourceWidth: number
  sourceHeight: number
  settings: ProcessingSettings
  /** Final processed image (full resolution, export quality). */
  processedBlob?: Blob
  /** Small thumbnail for library/list views. */
  thumbnailBlob?: Blob
  /** Legacy preview blob (kept for backward compat). */
  previewBlob?: Blob
}

export const defaultProcessingSettings: ProcessingSettings = {
  rotation: 0,
  enhancement: 'original',
  brightness: 0,
  contrast: 0,
}
