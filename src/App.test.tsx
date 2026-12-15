import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import App from './App'
import { setLocale } from './i18n'

vi.mock('virtual:pwa-register/solid', () => ({
  useRegisterSW: () => ({
    needRefresh: createSignal(false),
    offlineReady: createSignal(false),
    updateServiceWorker: vi.fn(),
  }),
}))

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    setLocale('en')
  })
  afterEach(cleanup)

  it('renders shell, footer, and toggles theme/language', async () => {
    render(() => <App />)
    expect(screen.getByTestId('section-title').textContent).toBe('Docura')
    expect(screen.getByTestId('app-footer')).toBeTruthy()

    const themeButton = screen.getByRole('button', { name: /Theme:/ })
    await fireEvent.click(themeButton)
    expect(document.documentElement.getAttribute('data-theme')).toBe('darkberry')

    const langButton = screen.getByRole('button', { name: 'Language' })
    await fireEvent.click(langButton)
    const spanish = screen.getByRole('menuitemradio', { name: 'Spanish' })
    await fireEvent.click(spanish)
    expect(screen.getByTestId('section-title').textContent).toBe('Docura')
  })
})
