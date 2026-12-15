import { describe, expect, it } from 'vitest'

describe('document-detection.service (safety net)', () => {
  it('exports the active detection API', async () => {
    const mod = await import('./document-detection.service')
    expect(typeof mod.detectDocument).toBe('function')
    expect(typeof mod.cancelDetection).toBe('function')
    expect(typeof mod.preloadDetection).toBe('function')
  })

  it('does not export dead warp contract (F-10)', async () => {
    const mod = await import('./document-detection.service')
    expect('warpDocument' in mod).toBe(false)
  })
})
