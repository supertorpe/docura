import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '../../i18n'
import type { OriginalImage } from '../../models/image'

const detectDocumentMock = vi.fn()

vi.mock('../../services/document-detection.service.ts', () => ({
  detectDocument: (...args: unknown[]) => detectDocumentMock(...args),
}))

import DetectionEditor from './DetectionEditor'

const image: OriginalImage = {
  id: 'img-1',
  blob: new Blob(['x'], { type: 'image/jpeg' }),
  mimeType: 'image/jpeg',
  width: 1000,
  height: 800,
  name: 'photo.jpg',
  source: 'camera',
  createdAt: 1,
  objectUrl: 'blob:img-1',
}

describe('DetectionEditor', () => {
  beforeEach(() => {
    localStorage.clear()
    setLocale('en')
    detectDocumentMock.mockReset()
  })
  afterEach(cleanup)

  it('shows detected quad and reports it via onChange', async () => {
    detectDocumentMock.mockResolvedValue({
      status: 'detected',
      corners: [
        { x: 100, y: 100 },
        { x: 900, y: 100 },
        { x: 900, y: 700 },
        { x: 100, y: 700 },
      ],
      confidence: 0.92,
      width: 1000,
      height: 800,
    })
    const onChange = vi.fn()
    render(() => <DetectionEditor image={image} onChange={onChange} />)

    expect(await screen.findByText(/Confidence/i)).toBeTruthy()
    // no accept/close buttons by default
    expect(screen.queryByRole('button', { name: 'Accept corners' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()

    const last = onChange.mock.calls.at(-1)?.[0]
    expect(last.valid).toBe(true)
    expect(last.source).toBe('detected')
    expect(last.corners).toHaveLength(4)
  })

  it('falls back to manual quad when not found', async () => {
    detectDocumentMock.mockResolvedValue({
      status: 'not-found',
      corners: null,
      confidence: 0,
      width: 1000,
      height: 800,
    })
    const onChange = vi.fn()
    render(() => <DetectionEditor image={image} onChange={onChange} />)

    expect(await screen.findByText('No document detected. Adjust the corners manually.')).toBeTruthy()
    const last = onChange.mock.calls.at(-1)?.[0]
    expect(last.valid).toBe(true)
    expect(last.source).toBe('manual')
  })

  it('shows error and still reports a valid manual quad', async () => {
    detectDocumentMock.mockResolvedValue({
      status: 'error',
      corners: null,
      confidence: 0,
      width: 1000,
      height: 800,
      message: 'boom',
    })
    const onChange = vi.fn()
    render(() => <DetectionEditor image={image} onChange={onChange} />)

    expect(await screen.findByText('boom')).toBeTruthy()
    const last = onChange.mock.calls.at(-1)?.[0]
    expect(last.valid).toBe(true)
    expect(last.source).toBe('manual')
  })

  it('falls back to generic error message when detection error has no detail', async () => {
    detectDocumentMock.mockResolvedValue({
      status: 'error',
      corners: null,
      confidence: 0,
      width: 1000,
      height: 800,
    })
    const onChange = vi.fn()
    render(() => <DetectionEditor image={image} onChange={onChange} />)

    expect(await screen.findByText('Detection failed. Adjust the corners manually.')).toBeTruthy()
    const last = onChange.mock.calls.at(-1)?.[0]
    expect(last.valid).toBe(true)
    expect(last.source).toBe('manual')
  })

  it('allows dragging a corner when initialCorners are provided', async () => {
    const onChange = vi.fn()
    const initialCorners = [
      { x: 100, y: 100 },
      { x: 900, y: 100 },
      { x: 900, y: 700 },
      { x: 100, y: 700 },
    ] as const
    const { container } = render(() => (
      <DetectionEditor image={image} initialCorners={initialCorners as any} onChange={onChange} autoDetect={false} />
    ))

    const img = container.querySelector('img')!
    vi.spyOn(img, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800, x: 0, y: 0, toJSON() { return this },
    } as DOMRect)

    const svg = container.querySelector('svg') as SVGSVGElement
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800, x: 0, y: 0, toJSON() { return this },
    } as DOMRect)

    const circles = Array.from(container.querySelectorAll('circle'))
    // Two circles per corner (hit area + visible). First corner hit area is index 0.
    const firstCornerHit = circles[0] as Element

    fireEvent.pointerDown(firstCornerHit, { clientX: 100, clientY: 100, pointerId: 1 })
    fireEvent.pointerMove(firstCornerHit, { clientX: 150, clientY: 160, pointerId: 1 })
    fireEvent.pointerUp(firstCornerHit, { clientX: 150, clientY: 160, pointerId: 1 })

    const last = onChange.mock.calls.at(-1)?.[0]
    expect(last.corners[0].x).toBe(150)
    expect(last.corners[0].y).toBe(160)
  })
})
