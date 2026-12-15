import { createSignal } from 'solid-js'
import { safeGet, safeSet } from './storage'

export const THEME_KEY = 'docura.theme'

export type Theme = 'light' | 'dark'

function readTheme(): Theme {
  return safeGet(THEME_KEY) === 'dark' ? 'dark' : 'light'
}

function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute(
    'data-theme',
    theme === 'dark' ? 'darkberry' : 'snowberry',
  )
}

const [dark, setDark] = createSignal(readTheme() === 'dark')

export function isDark(): boolean {
  return dark()
}

export function toggleTheme(): void {
  const next: Theme = dark() ? 'light' : 'dark'
  setDark(next === 'dark')
  applyTheme(next)
  safeSet(THEME_KEY, next)
}

export function initTheme(): void {
  const theme = readTheme()
  setDark(theme === 'dark')
  applyTheme(theme)
}
