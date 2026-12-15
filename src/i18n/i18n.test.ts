import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadJson, safeGet, safeSet } from '../lib/storage'
import { enDict } from './en'
import { esDict } from './es'
import { SETTINGS_KEY, applyDocumentLocale, locale, setLanguagePreference, setLocale, t } from './index'

describe('storage', () => {
  beforeEach(() => localStorage.clear())
  it('returns null/false on broken storage', () => {
    expect(loadJson('missing', () => ({}) )).toBeNull()
    localStorage.setItem('bad', '{nope')
    expect(loadJson('bad', (v) => v as object)).toBeNull()
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    expect(safeSet('k', 'v')).toBe(false)
    spy.mockRestore()
    expect(safeGet('missing')).toBeNull()
  })
})

describe('i18n', () => {
  beforeEach(() => {
    localStorage.clear()
    setLocale('en')
    document.documentElement.lang = 'en'
  })
  afterEach(() => vi.restoreAllMocks())

  it('translates keys and falls back to english', () => {
    setLocale('es')
    expect(t('app.tagline')).toBe('Escáner de documentos privado')
    setLocale('en')
    expect(t('app.tagline')).toBe('Private document scanner')
  })

  it('falls back to english when active locale is missing a key', () => {
    const original = esDict['app.tagline']
    delete (esDict as Record<string, string>)['app.tagline']
    try {
      setLocale('es')
      expect(t('app.tagline')).toBe(enDict['app.tagline'])
    } finally {
      esDict['app.tagline'] = original
      setLocale('en')
    }
  })

  it('persists preference and resolves auto from browser language', () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['es-MX', 'en-US'])
    setLanguagePreference('auto')
    expect(locale()).toBe('es')
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toMatchObject({ language: 'auto' })
    expect(document.documentElement.lang).toBe('es')
  })

  it('applyDocumentLocale applies stored preference', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ language: 'es' }))
    applyDocumentLocale()
    expect(document.documentElement.lang).toBe('es')
    expect(locale()).toBe('es')
  })
})
