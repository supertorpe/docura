import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import { setLocale } from '../i18n'

const updateServiceWorker = vi.fn()
const needRefreshSignal = createSignal(false)

vi.mock('virtual:pwa-register/solid', () => ({
  useRegisterSW: () => ({
    needRefresh: needRefreshSignal,
    offlineReady: createSignal(false),
    updateServiceWorker,
  }),
}))

import PwaPrompts from './PwaPrompts'

function dispatchBeforeInstallPrompt(): { prompt: ReturnType<typeof vi.fn>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }> } {
  const prompt = vi.fn().mockResolvedValue(undefined)
  const userChoice = Promise.resolve({ outcome: 'accepted' as const, platform: 'web' })
  const event = new Event('beforeinstallprompt') as Event & {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
  }
  event.prompt = prompt
  event.userChoice = userChoice
  window.dispatchEvent(event)
  return { prompt, userChoice }
}

describe('PwaPrompts', () => {
  beforeEach(() => {
    localStorage.clear()
    setLocale('en')
    updateServiceWorker.mockReset()
    needRefreshSignal[1](false)
  })
  afterEach(cleanup)

  it('shows install prompt on beforeinstallprompt and installs on confirm', async () => {
    render(() => <PwaPrompts />)
    const { prompt } = dispatchBeforeInstallPrompt()

    expect(await screen.findByTestId('pwa-install-dialog')).toBeTruthy()
    expect(screen.getByText('Install Docura')).toBeTruthy()

    await fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    expect(prompt).toHaveBeenCalledTimes(1)
  })

  it('dismisses install prompt and remembers the choice', async () => {
    render(() => <PwaPrompts />)
    dispatchBeforeInstallPrompt()

    expect(await screen.findByTestId('pwa-install-dialog')).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: 'Not now' }))

    expect(screen.queryByTestId('pwa-install-dialog')).toBeNull()
    expect(localStorage.getItem('docura.pwa.installDismissed')).toBe('1')
  })

  it('does not show install prompt when previously dismissed', async () => {
    localStorage.setItem('docura.pwa.installDismissed', '1')
    render(() => <PwaPrompts />)
    dispatchBeforeInstallPrompt()

    await Promise.resolve()
    expect(screen.queryByTestId('pwa-install-dialog')).toBeNull()
  })

  it('shows update dialog when a new version is available and updates on confirm', async () => {
    render(() => <PwaPrompts />)
    needRefreshSignal[1](true)

    expect(await screen.findByTestId('pwa-update-dialog')).toBeTruthy()
    expect(screen.getByText('Update available')).toBeTruthy()

    await fireEvent.click(screen.getByRole('button', { name: 'Reload to update' }))
    expect(updateServiceWorker).toHaveBeenCalledWith(true)
  })

  it('dismisses update dialog when user chooses later', async () => {
    render(() => <PwaPrompts />)
    needRefreshSignal[1](true)

    expect(await screen.findByTestId('pwa-update-dialog')).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: 'Later' }))

    expect(screen.queryByTestId('pwa-update-dialog')).toBeNull()
    expect(needRefreshSignal[0]()).toBe(false)
  })
})
