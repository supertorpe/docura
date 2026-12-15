import { For, Show, createEffect, onCleanup, type JSX } from 'solid-js'
import { t } from '../../i18n/index'
import { ChevronLeft, ChevronRight, Download, FileDown, GripVertical, ImagePlus, Images, Share2, Trash2 } from '../../components/icons'
import type { ExportFormat, ExportOptions } from './wizardExport'

type Exporting = { format: ExportFormat; current: number; total: number } | null
type DocPage = { id: string; name: string; url: string }

type Props = {
  pendingNewDocName: () => string
  targetDocumentId: () => string | null
  setPendingNewDoc: (id: string, name: string) => void
  handleRename: (name: string) => void | Promise<void>
  openAddPage: (docId: string) => void
  setCaptureMode: (mode: 'choose') => void
  docPages: () => DocPage[] | undefined
  loading?: () => boolean
  loadError?: () => unknown
  exporting: () => Exporting
  exportMenu: () => 'export' | 'share' | null
  setExportMenu: (value: 'export' | 'share' | null) => void
  shareFeedback?: () => string | null
  setShareFeedback?: (value: string | null) => void
  exportOptions?: () => ExportOptions
  setExportOptions?: (value: ExportOptions) => void
  pendingPdfAction?: () => 'export' | 'share' | null
  setPendingPdfAction?: (value: 'export' | 'share' | null) => void
  handleExport: (format: ExportFormat) => void | Promise<void>
  handleShare: (format: ExportFormat) => void | Promise<void>
  handleDownloadPage?: (imageId: string) => void | Promise<void>
  handleSharePage?: (imageId: string) => void | Promise<void>
  openEditPage: (docId: string, imageId: string) => void
  dragIndex: () => number | null
  dragOverIndex: () => number | null
  setDragIndex: (v: number | null) => void
  setDragOverIndex: (v: number | null) => void
  handleReorder: (from: number, to: number) => void | Promise<void>
  handleGripPointerDown: (e: PointerEvent, index: number) => void
  handleGripPointerMove: (e: PointerEvent) => void
  handleGripPointerUp: (e: PointerEvent) => void | Promise<void>
  setPendingRemovePage: (id: string | null) => void
}

export default function WizardDocumentStep(props: Props): JSX.Element {
  let exportMenuRef: HTMLDivElement | undefined
  let shareMenuRef: HTMLDivElement | undefined
  let exportBtnRef: HTMLButtonElement | undefined
  let shareBtnRef: HTMLButtonElement | undefined
  const pendingPdfAction = () => props.pendingPdfAction?.() ?? null
  const setPendingPdfAction = (value: 'export' | 'share' | null) => props.setPendingPdfAction?.(value)

  function closeMenu(restoreFocus = true) {
    const open = props.exportMenu()
    props.setExportMenu(null)
    if (!restoreFocus) return
    if (open === 'export') exportBtnRef?.focus()
    if (open === 'share') shareBtnRef?.focus()
  }

  function openPdfOptions(action: 'export' | 'share') {
    closeMenu(false)
    setPendingPdfAction(action)
  }

  async function confirmPdfOptions() {
    const action = pendingPdfAction()
    setPendingPdfAction(null)
    if (!action) return
    if (action === 'export') await props.handleExport('pdf')
    else await props.handleShare('pdf')
  }

  createEffect(() => {
    const open = props.exportMenu()
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      const inExport = !!exportMenuRef?.contains(target) || !!exportBtnRef?.contains(target)
      const inShare = !!shareMenuRef?.contains(target) || !!shareBtnRef?.contains(target)
      if (!inExport && !inShare) closeMenu(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    onCleanup(() => {
      document.removeEventListener('pointerdown', onPointerDown)
    })
  })

  return (
    <div class="mx-auto max-w-4xl space-y-4">
      <div>
        <label class="block text-sm font-medium text-[#505a63] dark:text-[rgba(255,255,255,0.72)]" for="doc-name">{t('document.name')}</label>
        <input
          id="doc-name"
          type="text"
          class="mt-1 w-full rounded-xl border border-[#e2e2e7] bg-white px-3 py-2 text-[#191c1f] outline-none focus:border-[#494fdf] dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a] dark:text-white"
          value={props.pendingNewDocName() || ''}
          onInput={(e) => props.setPendingNewDoc(props.targetDocumentId() ?? '', e.currentTarget.value)}
          onChange={(e) => { void props.handleRename(e.currentTarget.value) }}
        />
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="btn btn-primary inline-flex h-10 w-10 items-center justify-center p-0" aria-label={t('wizard.addImage')} title={t('wizard.addImage')} onClick={() => { const id = props.targetDocumentId(); if (id) { props.openAddPage(id); props.setCaptureMode('choose') } }}>
          <ImagePlus class="size-5" />
        </button>
        <div class="relative">
          <button ref={exportBtnRef} id="doc-export-btn" type="button" class="btn btn-outline inline-flex h-10 w-10 items-center justify-center p-0" aria-label={t('export.export')} title={t('export.export')} disabled={!!props.exporting()} aria-busy={!!props.exporting()} aria-haspopup="menu" aria-expanded={props.exportMenu() === 'export'} aria-controls="export-menu" onClick={() => { props.setShareFeedback?.(null); props.setExportMenu(props.exportMenu() === 'export' ? null : 'export') }}>
            <Show when={!!props.exporting()} fallback={<Download class="size-5" />}>
              <span class="inline-block size-5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
            </Show>
          </button>
          <Show when={props.exportMenu() === 'export'}>
            <div ref={exportMenuRef} id="export-menu" role="menu" aria-label={t('export.export')} class="absolute left-0 top-full z-20 mt-2 min-w-44 rounded-[16px] border border-[#e2e2e7] bg-white p-2 shadow-lg dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]">
              <button type="button" role="menuitem" disabled={!!props.exporting()} class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-[#f4f4f4] disabled:opacity-50 dark:hover:bg-black" onClick={() => void props.handleExport('zip')}><FileDown class="size-4" />{t('wizard.exportZip')}</button>
              <button type="button" role="menuitem" disabled={!!props.exporting()} class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-[#f4f4f4] disabled:opacity-50 dark:hover:bg-black" onClick={() => void props.handleExport('images')}><Images class="size-4" />{t('wizard.exportImages')}</button>
              <button type="button" role="menuitem" disabled={!!props.exporting()} class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-[#f4f4f4] disabled:opacity-50 dark:hover:bg-black" onClick={() => openPdfOptions('export')}><FileDown class="size-4" />{t('export.pdf')}</button>
            </div>
          </Show>
        </div>
        <div class="relative">
          <button ref={shareBtnRef} id="doc-share-btn" type="button" class="btn btn-outline inline-flex h-10 w-10 items-center justify-center p-0" aria-label={t('export.share')} title={t('export.share')} disabled={!!props.exporting()} aria-busy={!!props.exporting()} aria-haspopup="menu" aria-expanded={props.exportMenu() === 'share'} aria-controls="share-menu" onClick={() => { props.setShareFeedback?.(null); props.setExportMenu(props.exportMenu() === 'share' ? null : 'share') }}>
            <Share2 class="size-5" />
          </button>
          <Show when={props.exportMenu() === 'share'}>
            <div ref={shareMenuRef} id="share-menu" role="menu" aria-label={t('export.share')} class="absolute left-0 top-full z-20 mt-2 min-w-52 rounded-[16px] border border-[#e2e2e7] bg-white p-2 shadow-lg dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]">
              <p class="px-3 py-2 text-xs font-medium text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('export.chooseFormat')}</p>
              <button type="button" role="menuitem" disabled={!!props.exporting()} class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-[#f4f4f4] disabled:opacity-50 dark:hover:bg-black" onClick={() => void props.handleShare('zip')}><FileDown class="size-4" />{t('wizard.exportZip')}</button>
              <button type="button" role="menuitem" disabled={!!props.exporting()} class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-[#f4f4f4] disabled:opacity-50 dark:hover:bg-black" onClick={() => void props.handleShare('images')}><Images class="size-4" />{t('wizard.exportImages')}</button>
              <button type="button" role="menuitem" disabled={!!props.exporting()} class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-[#f4f4f4] disabled:opacity-50 dark:hover:bg-black" onClick={() => openPdfOptions('share')}><FileDown class="size-4" />{t('export.pdf')}</button>
            </div>
          </Show>
        </div>
        <Show when={props.exporting()}>
          <p class="text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]" role="status" aria-live="polite">
            {t('wizard.export')}… {props.exporting()!.current}/{props.exporting()!.total || (props.docPages() ?? []).length}
          </p>
        </Show>
        <Show when={props.shareFeedback?.() === 'downloaded'}>
          <p class="text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]" role="status" aria-live="polite">{t('export.downloadedFallback')}</p>
        </Show>
      </div>
      <Show when={!!props.loadError?.()}>
        <p role="alert" class="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{t('library.loadErrorTitle')}</p>
      </Show>
      <Show when={!props.loadError?.() && (props.docPages() ?? []).length > 0} fallback={
        <Show when={!props.loadError?.() && !props.loading?.()}>
          <p class="text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('library.emptyTitle')}</p>
        </Show>
      }>
        <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          <For each={props.docPages() ?? []}>{(img, i) => (
            <li
              data-page-index={i()}
              class={`overflow-hidden rounded-[16px] border bg-[#f4f4f4] dark:bg-[#16181a] ${props.dragOverIndex() === i() && props.dragIndex() !== null ? 'border-[#494fdf] ring-2 ring-[#494fdf]/30' : 'border-[#e2e2e7] dark:border-[rgba(255,255,255,0.12)]'}`}
              draggable={true}
              on:dragstart={(e: DragEvent) => { props.setDragIndex(i()); e.dataTransfer?.setData('text/plain', String(i())); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move' }}
              on:dragover={(e: DragEvent) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'move' }}
              on:drop={(e: DragEvent) => { e.preventDefault(); const from = props.dragIndex(); if (from !== null && from !== i()) void props.handleReorder(from, i()); props.setDragIndex(null); props.setDragOverIndex(null) }}
              on:dragend={() => { props.setDragIndex(null); props.setDragOverIndex(null) }}
            >
              <button type="button" class="block w-full" onClick={() => { const docId = props.targetDocumentId(); if (docId) props.openEditPage(docId, img.id) }} title={t('wizard.editPage')}>
                <img src={img.url} alt={img.name} class="aspect-[3/4] w-full object-cover" loading="lazy" />
              </button>
              <div class="flex items-center justify-between gap-1 px-2 py-1 text-xs text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 touch-none cursor-grab active:cursor-grabbing"
                  aria-label={t('wizard.editPage')}
                  onPointerDown={(e) => props.handleGripPointerDown(e, i())}
                  onPointerMove={props.handleGripPointerMove}
                  onPointerUp={(e) => void props.handleGripPointerUp(e)}
                  onPointerCancel={() => { props.setDragIndex(null); props.setDragOverIndex(null) }}
                ><GripVertical class="size-3" />{i() + 1}</button>
                <div class="inline-flex items-center gap-1">
                  <Show when={props.handleSharePage}>
                    <button type="button" class="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#f4f4f4] dark:hover:bg-black disabled:opacity-40" aria-label={t('export.sharePage')} title={t('export.sharePage')} disabled={!!props.exporting()} onClick={() => void props.handleSharePage?.(img.id)}>
                      <Share2 class="size-3.5" />
                    </button>
                  </Show>
                  <Show when={props.handleDownloadPage}>
                    <button type="button" class="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#f4f4f4] dark:hover:bg-black disabled:opacity-40" aria-label={t('export.downloadPage')} title={t('export.downloadPage')} disabled={!!props.exporting()} onClick={() => void props.handleDownloadPage?.(img.id)}>
                      <Download class="size-3.5" />
                    </button>
                  </Show>
                  <button type="button" class="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#f4f4f4] dark:hover:bg-black disabled:opacity-40" aria-label={t('wizard.moveLeft')} title={t('wizard.moveLeft')} disabled={i() === 0} onClick={() => void props.handleReorder(i(), i() - 1)}>
                    <ChevronLeft class="size-3.5" />
                  </button>
                  <button type="button" class="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#f4f4f4] dark:hover:bg-black disabled:opacity-40" aria-label={t('wizard.moveRight')} title={t('wizard.moveRight')} disabled={i() === (props.docPages() ?? []).length - 1} onClick={() => void props.handleReorder(i(), i() + 1)}>
                    <ChevronRight class="size-3.5" />
                  </button>
                  <button type="button" class="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30" aria-label={t('document.delete')} title={t('document.delete')} onClick={() => props.setPendingRemovePage(img.id)}>
                    <Trash2 class="size-3.5" />
                  </button>
                </div>
              </div>
            </li>
          )}</For>
        </ul>
      </Show>
      <Show when={pendingPdfAction() !== null && props.exportOptions && props.setExportOptions}>
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" tabIndex={-1} onClick={(e) => { if (e.target === e.currentTarget) setPendingPdfAction(null) }} onKeyDown={(e) => { if (e.key === 'Escape') setPendingPdfAction(null) }}>
          <div role="dialog" aria-modal="true" aria-label={t('export.options')} class="w-full max-w-md rounded-[20px] border border-[#e2e2e7] bg-white p-5 shadow-2xl dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]">
            <h2 class="text-base font-semibold text-[#191c1f] dark:text-white">{t('export.options')}</h2>
            <div class="mt-4 grid gap-3 sm:grid-cols-2">
              <label class="block text-sm">
                <span class="mb-1 block text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('export.pageSize')}</span>
                <select class="w-full rounded-xl border border-[#e2e2e7] bg-white px-3 py-2 text-sm dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a] dark:text-white" value={props.exportOptions!().pageSize} onChange={(e) => props.setExportOptions!({ ...props.exportOptions!(), pageSize: e.currentTarget.value as ExportOptions['pageSize'] })}>
                  <option value="a4">A4</option>
                  <option value="letter">Letter</option>
                  <option value="fit">{t('export.fit')}</option>
                </select>
              </label>
              <label class="block text-sm">
                <span class="mb-1 block text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('export.orientation')}</span>
                <select class="w-full rounded-xl border border-[#e2e2e7] bg-white px-3 py-2 text-sm dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a] dark:text-white" value={props.exportOptions!().orientation} onChange={(e) => props.setExportOptions!({ ...props.exportOptions!(), orientation: e.currentTarget.value as ExportOptions['orientation'] })}>
                  <option value="portrait">{t('export.portrait')}</option>
                  <option value="landscape">{t('export.landscape')}</option>
                </select>
              </label>
              <label class="block text-sm">
                <span class="mb-1 block text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('export.margin')}</span>
                <input type="number" min="0" max="50" step="1" class="w-full rounded-xl border border-[#e2e2e7] bg-white px-3 py-2 text-sm dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a] dark:text-white" value={props.exportOptions!().marginMm} onInput={(e) => props.setExportOptions!({ ...props.exportOptions!(), marginMm: Math.min(50, Math.max(0, Number(e.currentTarget.value || 0))) })} />
              </label>
              <label class="block text-sm">
                <span class="mb-1 block text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('export.quality')}</span>
                <select class="w-full rounded-xl border border-[#e2e2e7] bg-white px-3 py-2 text-sm dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a] dark:text-white" value={String(props.exportOptions!().quality)} onChange={(e) => props.setExportOptions!({ ...props.exportOptions!(), quality: Number(e.currentTarget.value) })}>
                  <option value="0.75">{t('export.quality.small')}</option>
                  <option value="0.92">{t('export.quality.standard')}</option>
                  <option value="0.98">{t('export.quality.high')}</option>
                </select>
              </label>
            </div>
            <p class="mt-3 text-xs text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('export.filename')}: {(props.pendingNewDocName() || 'docura')}.pdf</p>
            <div class="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" class="btn btn-outline" onClick={() => setPendingPdfAction(null)}>{t('nav.close')}</button>
              <button type="button" class="btn btn-primary" onClick={() => void confirmPdfOptions()}>{pendingPdfAction() === 'share' ? t('export.share') : t('export.pdf')}</button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  )
}
