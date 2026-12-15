import { For, Show, createSignal, onCleanup, onMount, type JSX } from 'solid-js'
import { Languages } from './icons'
import { locale, setLocale, t, type Locale } from '../i18n/index'

const TRIGGER_CLASS = 'rounded-full p-2 hover:bg-[#f4f4f4] dark:hover:bg-[#16181a] transition-colors'
const ITEM_CLASS =
  'flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-[#f4f4f4] dark:hover:bg-[#16181a]'

const OPTIONS: { value: Locale; label: string; flag: string }[] = [
  { value: 'en', label: 'English', flag: 'gb' },
  { value: 'es', label: 'Español', flag: 'es' },
  { value: 'ca', label: 'Català', flag: 'es-ct' },
  { value: 'eu', label: 'Euskara', flag: 'es-pv' },
  { value: 'gl', label: 'Galego', flag: 'es-ga' },
  { value: 'fr', label: 'Français', flag: 'fr' },
  { value: 'it', label: 'Italiano', flag: 'it' },
  { value: 'de', label: 'Deutsch', flag: 'de' },
  { value: 'ru', label: 'Русский', flag: 'ru' },
  { value: 'ka', label: 'ქართული', flag: 'ge' },
]

export function LanguageMenu(): JSX.Element {
  const [open, setOpen] = createSignal(false)
  let rootRef: HTMLDivElement | undefined

  function onDocClick(e: MouseEvent) {
    if (!rootRef?.contains(e.target as Node)) setOpen(false)
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') setOpen(false)
  }
  onMount(() => {
    document.addEventListener('click', onDocClick)
    document.addEventListener('keydown', onKey)
  })
  onCleanup(() => {
    document.removeEventListener('click', onDocClick)
    document.removeEventListener('keydown', onKey)
  })

  return (
    <div class="relative" ref={rootRef}>
      <button
        type="button"
        aria-label={t('topbar.language')}
        title={t('topbar.language')}
        aria-haspopup="menu"
        aria-expanded={open()}
        onClick={() => setOpen(v => !v)}
        class={TRIGGER_CLASS}
      >
        <Languages class="size-5 shrink-0" />
      </button>
      <Show when={open()}>
        <div role="menu" class="absolute right-0 top-full z-50 mt-2 min-w-44 rounded-[20px] border border-[#e2e2e7] bg-white p-2 shadow-lg dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]">
          <For each={OPTIONS}>{(opt) => {
            const selected = () => locale() === opt.value
            return (
              <button
                type="button"
                role="menuitemradio"
                aria-checked={selected()}
                class={ITEM_CLASS}
                classList={{ 'bg-[#f4f4f4] dark:bg-black font-medium': selected() }}
                onClick={() => { setLocale(opt.value); setOpen(false) }}
              >
                <span class={`fi fi-${opt.flag} inline-block shrink-0 rounded-[2px]`} style={{ width: '1.25em', height: '0.9375em' }} aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            )
          }}</For>
        </div>
      </Show>
    </div>
  )
}
