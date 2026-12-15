import { cleanup, render, screen } from '@solidjs/testing-library'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { mockGetDocument, mockGetStoredImage, mockGetDraft } = vi.hoisted(() => ({
  mockGetDocument: vi.fn(),
  mockGetStoredImage: vi.fn(),
  mockGetDraft: vi.fn(),
}))

vi.mock('../../services/db', () => ({
  getDocument: mockGetDocument,
  getStoredImage: mockGetStoredImage,
  getDraft: mockGetDraft,
}))

import { WizardProvider, useWizard } from './wizardContext'

function Probe() {
  const w = useWizard()
  return (
    <div>
      <div data-testid="open">{String(w.open())}</div>
      <div data-testid="step">{String(w.state().step)}</div>
      <div data-testid="mode">{w.mode()}</div>
      <div data-testid="name">{w.pendingNewDocName()}</div>
      <button onClick={() => w.openDocument('doc-1')}>open-doc</button>
      <button onClick={() => w.openAddPage('doc-1')}>add-page</button>
      <button onClick={() => w.openEditPage('doc-1', 'img-1')}>edit-page</button>
    </div>
  )
}

describe('wizardContext (safety net)', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('openDocument sets wizard state and loads document name', async () => {
    mockGetDocument.mockResolvedValue({ id: 'doc-1', name: 'My Doc', pageIds: [], createdAt: 1, updatedAt: 1 })
    render(() => <WizardProvider><Probe /></WizardProvider>)

    screen.getByText('open-doc').click()

    expect(screen.getByTestId('open').textContent).toBe('true')
    expect(screen.getByTestId('step').textContent).toBe('3')
    expect(screen.getByTestId('mode').textContent).toBe('add-page')
    expect(await screen.findByText('My Doc')).toBeTruthy()
  })

  it('openAddPage sets wizard state and loads document name', async () => {
    mockGetDocument.mockResolvedValue({ id: 'doc-1', name: 'My Doc', pageIds: [], createdAt: 1, updatedAt: 1 })
    render(() => <WizardProvider><Probe /></WizardProvider>)

    screen.getByText('add-page').click()

    expect(screen.getByTestId('open').textContent).toBe('true')
    expect(screen.getByTestId('step').textContent).toBe('0')
    expect(await screen.findByText('My Doc')).toBeTruthy()
  })

  it('openDocument keeps wizard open when document load fails (F-12)', async () => {
    const errors: unknown[] = []
    const onUnhandled = (e: PromiseRejectionEvent) => { errors.push(e.reason); e.preventDefault() }
    window.addEventListener('unhandledrejection', onUnhandled)
    mockGetDocument.mockRejectedValue(new Error('db down'))

    render(() => <WizardProvider><Probe /></WizardProvider>)
    screen.getByText('open-doc').click()

    await new Promise((r) => setTimeout(r, 20))
    window.removeEventListener('unhandledrejection', onUnhandled)

    expect(screen.getByTestId('open').textContent).toBe('true')
    expect(screen.getByTestId('step').textContent).toBe('3')
    expect(errors).toHaveLength(0)
  })

  it('openEditPage loads image, draft and document name (safety net for F-09)', async () => {
    mockGetStoredImage.mockResolvedValue({ id: 'img-1', name: 'img.jpg', blob: new Blob(['x']), mimeType: 'image/jpeg', width: 1, height: 1, source: 'camera', createdAt: 1, objectUrl: 'blob:img-1' })
    mockGetDraft.mockResolvedValue({ imageId: 'img-1', corners: [{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}], detection: null, source: 'manual' })
    mockGetDocument.mockResolvedValue({ id: 'doc-1', name: 'My Doc', pageIds: ['img-1'], createdAt: 1, updatedAt: 1 })
    render(() => <WizardProvider><Probe /></WizardProvider>)

    screen.getByText('edit-page').click()

    expect(screen.getByTestId('open').textContent).toBe('true')
    expect(screen.getByTestId('step').textContent).toBe('2')
    expect(screen.getByTestId('mode').textContent).toBe('edit-page')
    expect(await screen.findByText('My Doc')).toBeTruthy()
  })
})
