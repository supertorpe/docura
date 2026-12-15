import { createSignal, onCleanup, onMount, Show } from 'solid-js'
import type { JSX } from 'solid-js'
import { useRegisterSW } from 'virtual:pwa-register/solid'
import { t } from '../i18n/index'
import { safeGet, safeSet } from '../lib/storage'

const INSTALL_DISMISSED_KEY = 'docura.pwa.installDismissed'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

function wasInstallDismissed(): boolean {
  return safeGet(INSTALL_DISMISSED_KEY) === '1'
}

export default function PwaPrompts(): JSX.Element {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true })

  const [installEvent, setInstallEvent] = createSignal<BeforeInstallPromptEvent | null>(null)
  const [installDismissed, setInstallDismissed] = createSignal(wasInstallDismissed())
  const [updating, setUpdating] = createSignal(false)

  const showInstall = (): boolean =>
    installEvent() !== null && !installDismissed() && !isStandalone()

  onMount(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstallEvent(null)
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onInstalled)
    onCleanup(() => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    })
  })

  async function handleInstall(): Promise<void> {
    const event = installEvent()
    if (!event) return
    await event.prompt()
    try {
      await event.userChoice
    } finally {
      setInstallEvent(null)
    }
  }

  function handleInstallDismiss(): void {
    safeSet(INSTALL_DISMISSED_KEY, '1')
    setInstallDismissed(true)
    setInstallEvent(null)
  }

  async function handleUpdate(): Promise<void> {
    setUpdating(true)
    await updateServiceWorker(true)
  }

  function handleUpdateLater(): void {
    setNeedRefresh(false)
  }

  function onDialogKeyDown(event: KeyboardEvent, onCancel: () => void): void {
    if (event.key === 'Escape') onCancel()
  }

  return (
    <>
      <Show when={showInstall()}>
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          tabIndex={-1}
          data-testid="pwa-install-dialog"
          onClick={(event) => {
            if (event.target === event.currentTarget) handleInstallDismiss()
          }}
          onKeyDown={(event) => onDialogKeyDown(event, handleInstallDismiss)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('pwa.installTitle')}
            class="w-full max-w-md rounded-[20px] border border-[#e2e2e7] bg-white p-5 shadow-2xl dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]"
          >
            <h2 class="text-base font-semibold text-[#191c1f] dark:text-white">{t('pwa.installTitle')}</h2>
            <p class="mt-2 text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('pwa.installBody')}</p>
            <div class="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" class="btn btn-outline" onClick={handleInstallDismiss}>
                {t('pwa.notNow')}
              </button>
              <button type="button" class="btn btn-primary" onClick={() => void handleInstall()}>
                {t('pwa.install')}
              </button>
            </div>
          </div>
        </div>
      </Show>

      <Show when={needRefresh()}>
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          tabIndex={-1}
          data-testid="pwa-update-dialog"
          onClick={(event) => {
            if (event.target === event.currentTarget) handleUpdateLater()
          }}
          onKeyDown={(event) => onDialogKeyDown(event, handleUpdateLater)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('pwa.updateTitle')}
            class="w-full max-w-md rounded-[20px] border border-[#e2e2e7] bg-white p-5 shadow-2xl dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]"
          >
            <h2 class="text-base font-semibold text-[#191c1f] dark:text-white">{t('pwa.updateTitle')}</h2>
            <p class="mt-2 text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('pwa.updateBody')}</p>
            <div class="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" class="btn btn-outline" onClick={handleUpdateLater} disabled={updating()}>
                {t('pwa.later')}
              </button>
              <button type="button" class="btn btn-primary" onClick={() => void handleUpdate()} disabled={updating()}>
                {t('pwa.updateNow')}
              </button>
            </div>
          </div>
        </div>
      </Show>
    </>
  )
}
