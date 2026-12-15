import { createEffect, createSignal } from 'solid-js'
import type { JSX, ParentProps } from 'solid-js'
import { useLocation } from '@solidjs/router'
import { Topbar } from './Topbar'
import { sectionTitleForPath } from '../lib/sectionTitle'
import { t } from '../i18n/index'
import { WizardProvider, useWizard } from '../features/wizard/wizardContext'
import WizardModal from '../features/wizard/WizardModal'
import PwaPrompts from './PwaPrompts'
import { Database, Plus } from './icons'
import StorageDialog from './StorageDialog'

export function Layout(props: ParentProps): JSX.Element {
  return (
    <WizardProvider>
      <Shell>{props.children}</Shell>
    </WizardProvider>
  )
}

function Shell(props: ParentProps): JSX.Element {
  const location = useLocation()
  const wizard = useWizard()
  const [storageOpen, setStorageOpen] = createSignal(false)
  let mainRef: HTMLElement | undefined

  createEffect(() => {
    location.pathname
    mainRef?.focus()
  })

  return (
    <>
      <a
        href="#main"
        class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-neutral-900 focus:shadow"
      >
        {t('nav.skipToContent')}
      </a>
      <div class="flex h-screen flex-col overflow-hidden bg-white text-[#191c1f] dark:bg-black dark:text-white">
        <Topbar />
        <p role="status" aria-live="polite" class="sr-only">
          {t(sectionTitleForPath(location.pathname))}
        </p>
        <main id="main" ref={mainRef} tabindex="-1" class="min-h-0 flex-1 overflow-y-auto px-4 py-8 pb-32">
          <div class="mx-auto w-full max-w-6xl">{props.children}</div>
        </main>
        <footer
          data-testid="app-footer"
          class="fixed bottom-0 left-0 right-0 z-10 flex h-20 items-center justify-center gap-10 border-t border-[#e2e2e7] bg-white/95 backdrop-blur-md dark:border-[rgba(255,255,255,0.12)] dark:bg-black/95"
        >
          <button
            type="button"
            onClick={() => setStorageOpen(true)}
            class="flex flex-col items-center gap-1.5 text-[#505a63] hover:text-[#191c1f] dark:text-[rgba(255,255,255,0.72)] dark:hover:text-white transition-colors"
          >
            <Database class="size-5" />
            <span class="text-[10px] font-medium uppercase tracking-wider">{t('storage.title')}</span>
          </button>
          <button
            type="button"
            onClick={() => wizard.openNewDocument()}
            class="flex flex-col items-center gap-1.5 text-[#505a63] hover:text-[#191c1f] dark:text-[rgba(255,255,255,0.72)] dark:hover:text-white transition-colors"
          >
            <Plus class="size-5" />
            <span class="text-[10px] font-medium uppercase tracking-wider">{t('wizard.newDocument')}</span>
          </button>
        </footer>
        <StorageDialog open={storageOpen()} onClose={() => setStorageOpen(false)} onDataChanged={() => window.dispatchEvent(new Event('docura:data-changed'))} />
        <WizardModal />
        <PwaPrompts />
      </div>
    </>
  )
}
