import { createSignal } from 'solid-js'
import * as i18n from '@solid-primitives/i18n'
import { loadJson, saveJson } from '../lib/storage'
import { enDict } from './en'
import { esDict } from './es'
import { caDict } from './ca'
import { euDict } from './eu'
import { glDict } from './gl'
import { frDict } from './fr'
import { itDict } from './it'
import { deDict } from './de'
import { ruDict } from './ru'
import { kaDict } from './ka'

export const SETTINGS_KEY = 'docura.settings'

export const locales = ['en', 'es', 'ca', 'eu', 'gl', 'fr', 'it', 'de', 'ru', 'ka'] as const
export type Locale = (typeof locales)[number]
export const languagePreferences = ['auto', ...locales] as const
export type LanguagePreference = (typeof languagePreferences)[number]

const dictionaries: Record<Locale, Record<string, string>> = {
  en: enDict,
  es: esDict,
  ca: caDict,
  eu: euDict,
  gl: glDict,
  fr: frDict,
  it: itDict,
  de: deDict,
  ru: ruDict,
  ka: kaDict,
}

function normalizeLocale(value: unknown): Locale | null {
  return typeof value === 'string' && (locales as readonly string[]).includes(value) ? (value as Locale) : null
}

function normalizePreference(value: unknown): LanguagePreference {
  return value === 'auto' || normalizeLocale(value) ? (value as LanguagePreference) : 'auto'
}

function parseStoredPreference(raw: unknown): LanguagePreference {
  if (typeof raw === 'string') return normalizePreference(raw)
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    return normalizePreference((raw as { language?: unknown }).language)
  }
  return 'auto'
}

function detectLocale(): Locale {
  if (typeof navigator === 'undefined') return 'en'
  const candidates = [...(Array.isArray(navigator.languages) ? navigator.languages : []), navigator.language]
  for (const candidate of candidates) {
    const tag = candidate?.toLowerCase() ?? ''
    if (tag.startsWith('es')) return 'es'
    if (tag.startsWith('ca')) return 'ca'
    if (tag.startsWith('eu')) return 'eu'
    if (tag.startsWith('gl')) return 'gl'
    if (tag.startsWith('fr')) return 'fr'
    if (tag.startsWith('it')) return 'it'
    if (tag.startsWith('de')) return 'de'
    if (tag.startsWith('ru')) return 'ru'
    if (tag.startsWith('ka')) return 'ka'
    if (tag.startsWith('en')) return 'en'
  }
  return 'en'
}

function resolveLocale(preference: LanguagePreference): Locale {
  return preference === 'auto' ? detectLocale() : preference
}

function readStoredPreference(): LanguagePreference {
  return loadJson<LanguagePreference>(SETTINGS_KEY, parseStoredPreference) ?? 'auto'
}

function persistPreference(preference: LanguagePreference): void {
  const previous = loadJson<Record<string, unknown>>(SETTINGS_KEY, (raw) =>
    raw !== null && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null,
  )
  saveJson(SETTINGS_KEY, { ...(previous ?? {}), language: preference })
}

const [preferenceSignal, setPreferenceSignal] = createSignal<LanguagePreference>(readStoredPreference())
const [localeSignal, setLocaleSignal] = createSignal<Locale>(resolveLocale(preferenceSignal()))

export const locale = localeSignal

export function languagePreference(): LanguagePreference {
  return preferenceSignal()
}

function applyLocale(next: Locale): void {
  setLocaleSignal(next)
  if (typeof document !== 'undefined') document.documentElement.lang = next
}

export function applyDocumentLocale(): void {
  const pref = readStoredPreference()
  setPreferenceSignal(pref)
  applyLocale(resolveLocale(pref))
}

export function setLanguagePreference(next: LanguagePreference): void {
  const normalized = normalizePreference(next)
  setPreferenceSignal(normalized)
  applyLocale(resolveLocale(normalized))
  persistPreference(normalized)
}

export function setLocale(next: Locale): void {
  setLanguagePreference(normalizeLocale(next) ?? 'en')
}

function activeDict(): Record<string, string> {
  return { ...enDict, ...dictionaries[localeSignal()] }
}

export const t = i18n.translator(activeDict, i18n.resolveTemplate)
