import { beforeEach, describe, expect, it } from 'vitest'
import { THEME_KEY, initTheme, isDark, toggleTheme } from './theme'

describe('theme', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })

  it('defaults to light and applies snowberry', () => {
    initTheme()
    expect(isDark()).toBe(false)
    expect(document.documentElement.getAttribute('data-theme')).toBe('snowberry')
  })

  it('loads stored dark theme', () => {
    localStorage.setItem(THEME_KEY, 'dark')
    initTheme()
    expect(isDark()).toBe(true)
    expect(document.documentElement.getAttribute('data-theme')).toBe('darkberry')
  })

  it('toggles and persists', () => {
    initTheme()
    toggleTheme()
    expect(isDark()).toBe(true)
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('darkberry')
  })
})
