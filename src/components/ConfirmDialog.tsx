import type { JSX } from 'solid-js'
import { Show } from 'solid-js'
import { t } from '../i18n/index'

interface Props {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmDialog(props: Props): JSX.Element {
  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') props.onCancel()
  }

  return (
    <Show when={props.open}>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        tabIndex={-1}
        onClick={(event) => {
          if (event.target === event.currentTarget) props.onCancel()
        }}
        onKeyDown={onKeyDown}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={props.title}
          class="w-full max-w-md rounded-[20px] border border-[#e2e2e7] bg-white p-5 shadow-2xl dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]"
        >
          <h2 class="text-base font-semibold text-[#191c1f] dark:text-white">{props.title}</h2>
          <p class="mt-2 text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{props.message}</p>
          <div class="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" class="btn btn-outline" onClick={props.onCancel}>
              {props.cancelLabel ?? t('nav.close')}
            </button>
            <button
              type="button"
              class={props.danger === false ? 'btn btn-primary' : 'btn btn-error'}
              onClick={props.onConfirm}
            >
              {props.confirmLabel ?? t('document.delete')}
            </button>
          </div>
        </div>
      </div>
    </Show>
  )
}
