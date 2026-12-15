import { Show, createResource, createSignal, type JSX } from 'solid-js'
import { t } from '../i18n/index'
import { clearDerivedImages, getStorageInfo } from '../services/db'
import { createBackupBlob, parseBackupBlob, restoreBackup } from '../services/backup.service'

type Props = {
  open: boolean
  onClose: () => void
  onDataChanged?: () => void
}

export default function StorageDialog(props: Props): JSX.Element {
  const [storageInfo, { refetch: refetchStorage }] = createResource(() => props.open, async (open) => {
    if (!open) return null
    const info = await getStorageInfo()
    const estimate = typeof navigator !== 'undefined' && navigator.storage?.estimate ? await navigator.storage.estimate() : null
    return { ...info, estimate }
  })
  const [clearingDerived, setClearingDerived] = createSignal(false)
  const [backupBusy, setBackupBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const [pendingRestore, setPendingRestore] = createSignal<{ file: File; documents: number; pages: number } | null>(null)
  let restoreInputRef: HTMLInputElement | undefined

  function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  async function handleClearDerived() {
    if (clearingDerived()) return
    setClearingDerived(true)
    setError(null)
    try {
      const cleared = await clearDerivedImages()
      if (cleared > 0) {
        await refetchStorage()
        props.onDataChanged?.()
      }
    } catch (err) {
      console.error('Docura clear derived error', err)
      setError(t('errors.saveFailed'))
    } finally {
      setClearingDerived(false)
    }
  }

  async function handleBackup() {
    if (backupBusy()) return
    setBackupBusy(true)
    setError(null)
    try {
      const blob = await createBackupBlob()
      const { downloadBlob } = await import('../services/export.service')
      downloadBlob(blob, `docura-backup-${new Date().toISOString().slice(0,10)}.zip`)
    } catch (err) {
      console.error('Docura backup error', err)
      setError(t('backup.invalid'))
    } finally {
      setBackupBusy(false)
    }
  }

  async function handleRestoreFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setError(null)
    try {
      const preview = await parseBackupBlob(file)
      setPendingRestore({ file, documents: preview.manifest.counts.documents, pages: preview.manifest.counts.images })
    } catch (err) {
      console.error('Docura restore preview error', err)
      setError(t('backup.invalid'))
    }
  }

  async function confirmRestore(mode: 'merge' | 'replace') {
    const pending = pendingRestore()
    if (!pending || backupBusy()) return
    setBackupBusy(true)
    setError(null)
    try {
      await restoreBackup(pending.file, mode)
      setPendingRestore(null)
      await refetchStorage()
      props.onDataChanged?.()
    } catch (err) {
      console.error('Docura restore error', err)
      setError(t('backup.invalid'))
    } finally {
      setBackupBusy(false)
    }
  }

  return (
    <Show when={props.open}>
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" tabIndex={-1} onClick={(e) => { if (e.target === e.currentTarget) props.onClose() }} onKeyDown={(e) => { if (e.key === 'Escape') { if (pendingRestore()) setPendingRestore(null); else props.onClose() } }}>
        <div role="dialog" aria-modal="true" aria-label={t('storage.title')} class="w-full max-w-lg rounded-[20px] border border-[#e2e2e7] bg-white p-5 shadow-2xl dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]">
          <div class="flex items-start justify-between gap-3">
            <h2 class="text-base font-semibold text-[#191c1f] dark:text-white">{t('storage.title')}</h2>
            <button type="button" class="btn btn-ghost btn-sm" onClick={props.onClose}>{t('nav.close')}</button>
          </div>
          <Show when={error()}><p role="alert" class="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error()}</p></Show>
          <Show when={storageInfo()} fallback={<p class="mt-3 text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('storage.usageUnknown')}</p>}>
            {(info) => (
              <div class="mt-3 space-y-1 text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">
                <p>{t('storage.documents')}: {info().documents} · {t('storage.pages')}: {info().pages}</p>
                <p>{t('storage.approxSize')}: {formatBytes(info().approxBytes)}</p>
                <p>{t('storage.usage')}: {(() => { const est = info().estimate; return est?.usage != null && est?.quota != null ? `${formatBytes(est.usage)} / ${formatBytes(est.quota)}` : t('storage.usageUnknown') })()}</p>
                <Show when={(() => { const est = info().estimate; return est?.usage != null && est?.quota != null && est.quota > 0 && (est.usage / est.quota) > 0.9 })()}>
                  <p class="text-amber-700 dark:text-amber-300" role="status">{t('storage.low')}</p>
                </Show>
              </div>
            )}
          </Show>
          <div class="mt-4">
            <button type="button" class="btn btn-outline" disabled={clearingDerived() || (storageInfo()?.derivedBytes ?? 0) === 0} onClick={() => void handleClearDerived()}>{t('storage.clearDerived')}</button>
            <p class="mt-2 text-xs text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('storage.clearDerivedHint')}</p>
          </div>
          <div class="mt-5 border-t border-[#e2e2e7] pt-4 dark:border-[rgba(255,255,255,0.12)]">
            <h3 class="text-sm font-semibold text-[#191c1f] dark:text-white">{t('backup.title')}</h3>
            <div class="mt-3 flex flex-wrap gap-2">
              <button type="button" class="btn btn-outline" disabled={backupBusy()} onClick={() => void handleBackup()}>{t('backup.export')}</button>
              <button type="button" class="btn btn-outline" disabled={backupBusy()} onClick={() => restoreInputRef?.click()}>{t('backup.restore')}</button>
              <input ref={restoreInputRef} type="file" accept=".zip,application/zip" class="sr-only" aria-label={t('backup.restore')} onChange={(e) => void handleRestoreFile(e)} />
            </div>
          </div>
        </div>

        <Show when={!!pendingRestore()}>
          <div class="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) setPendingRestore(null) }}>
            <div role="dialog" aria-modal="true" aria-label={t('backup.restore')} class="w-full max-w-md rounded-[20px] border border-[#e2e2e7] bg-white p-5 shadow-2xl dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]">
              <h2 class="text-base font-semibold text-[#191c1f] dark:text-white">{t('backup.restore')}</h2>
              <p class="mt-2 text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('backup.restoreConfirm')}</p>
              <p class="mt-2 text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('backup.preview', { documents: String(pendingRestore()!.documents), pages: String(pendingRestore()!.pages) })}</p>
              <div class="mt-5 flex flex-wrap justify-end gap-2">
                <button type="button" class="btn btn-outline" onClick={() => setPendingRestore(null)}>{t('nav.close')}</button>
                <button type="button" class="btn btn-outline" disabled={backupBusy()} onClick={() => void confirmRestore('merge')}>{t('backup.merge')}</button>
                <button type="button" class="btn btn-primary" disabled={backupBusy()} onClick={() => void confirmRestore('replace')}>{t('backup.replace')}</button>
              </div>
            </div>
          </div>
        </Show>
      </div>
    </Show>
  )
}
