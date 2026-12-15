import { Show, type JSX } from 'solid-js'
import { Moon, Sun } from './icons'
import { isDark, toggleTheme } from '../lib/theme'
import { t } from '../i18n/index'
import { LanguageMenu } from './LanguageMenu'

function GithubIcon(props: { class?: string }): JSX.Element {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" class={props.class} aria-hidden="true">
      <path d="M0 0h24v24H0z" fill="none" />
      <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2c2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2a4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6c-.6.6-.6 1.2-.5 2V21" />
    </svg>
  )
}

export function Topbar(): JSX.Element {
  return (
    <header class="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-[#e2e2e7] bg-white/95 px-4 backdrop-blur-md dark:border-[rgba(255,255,255,0.12)] dark:bg-black/95">
      <div class="flex min-w-0 items-baseline gap-1.5">
        <span data-testid="section-title" class="truncate text-[20px] font-medium tracking-[-0.01em]" style="font-family: Inter, sans-serif;">
          {t('app.name')}
        </span>
        <span data-testid="app-version" class="shrink-0 text-[11px] font-medium text-[#8d969e] dark:text-[rgba(255,255,255,0.45)]">
          v{__APP_VERSION__}
        </span>
      </div>
      <div class="flex items-center gap-1">
        <a
          href="https://github.com/supertorpe/docura"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub"
          title="GitHub"
          class="rounded-full p-2 hover:bg-[#f4f4f4] dark:hover:bg-[#16181a] transition-colors"
        >
          <GithubIcon class="size-5 shrink-0" />
        </a>
        <LanguageMenu />
        <button
          type="button"
          aria-label={`${t('settings.theme')}: ${isDark() ? t('settings.dark') : t('settings.light')}`}
          title={t('settings.theme')}
          aria-pressed={isDark()}
          onClick={toggleTheme}
          class="rounded-full p-2 hover:bg-[#f4f4f4] dark:hover:bg-[#16181a] transition-colors"
        >
          <Show when={isDark()} fallback={<Moon class="size-5 shrink-0" />}>
            <Sun class="size-5 shrink-0" />
          </Show>
        </button>
      </div>
    </header>
  )
}
