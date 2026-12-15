import { describe, expect, it } from 'vitest'
import { scoreQuad } from './detectDocument'

describe('scoreQuad', () => {
  it('prefers a rectangular document-like quad over a thin large quad', () => {
    const rect = [{x:100,y:100},{x:900,y:100},{x:900,y:1300},{x:100,y:1300}] as const
    const thin = [{x:0,y:0},{x:1000,y:0},{x:1000,y:80},{x:0,y:80}] as const
    expect(scoreQuad([...rect], 1000, 1400)).toBeGreaterThan(scoreQuad([...thin], 1000, 1400))
  })
})
