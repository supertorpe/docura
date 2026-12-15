import { describe, expect, it } from 'vitest'
import { defaultInsetQuad, isQuadValid, orderQuad, scaleQuad } from './geometry'

describe('geometry', () => {
  it('orders points to TL,TR,BR,BL', () => {
    expect(orderQuad([{x:100,y:10},{x:10,y:10},{x:100,y:100},{x:10,y:100}])).toEqual([
      {x:10,y:10},{x:100,y:10},{x:100,y:100},{x:10,y:100}
    ])
  })

  it('scales quad to original image coords', () => {
    expect(scaleQuad([{x:1,y:2},{x:3,y:2},{x:3,y:4},{x:1,y:4}], 10, 10, 100, 200))
      .toEqual([{x:10,y:40},{x:30,y:40},{x:30,y:80},{x:10,y:80}])
  })

  it('rejects self-intersecting and tiny quads', () => {
    const w = 1000; const h = 1000
    expect(isQuadValid([{x:10,y:10},{x:900,y:900},{x:900,y:10},{x:10,y:900}], w, h)).toBe(false)
    expect(isQuadValid([{x:10,y:10},{x:20,y:10},{x:20,y:20},{x:10,y:20}], w, h)).toBe(false)
    expect(isQuadValid(defaultInsetQuad(w,h), w, h)).toBe(true)
  })
})
