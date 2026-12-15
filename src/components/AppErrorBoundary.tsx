import { ErrorBoundary, type JSX, type ParentProps } from 'solid-js'
import { t } from '../i18n/index'

function Fallback(err: unknown, reset: () => void): JSX.Element {
  console.error('[Docura] Render error', err)
  return (
    <div class="min-h-screen bg-[#eeeff1] px-4 py-10 text-[#191c1f] dark:bg-black dark:text-white">
      <div class="mx-auto max-w-xl rounded-[20px] border border-[#e2e2e7] bg-[#f4f4f4] p-8 text-center dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]">
        <h1 class="text-[24px] font-medium">{t('app.errorTitle')}</h1>
        <p class="mt-3 text-[16px] leading-[1.5] text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('app.errorBody')}</p>
        <button
          type="button"
          class="mt-6 inline-flex items-center rounded-full bg-[#191c1f] px-5 py-3 text-[14px] font-semibold text-white hover:opacity-90 dark:bg-white dark:text-black"
          onClick={() => { reset(); window.location.reload() }}
        >
          {t('app.reload')}
        </button>
      </div>
    </div>
  )
}

export default function AppErrorBoundary(props: ParentProps): JSX.Element {
  return <ErrorBoundary fallback={Fallback}>{props.children}</ErrorBoundary>
}
