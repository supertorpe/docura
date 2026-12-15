import { For, Show, createEffect, createMemo, createResource, createSignal, onCleanup } from 'solid-js'
import type { JSX } from 'solid-js'
import { t } from '../i18n/index'
import { deleteDocument, loadLibraryData, renameDocumentRecord } from '../services/document-actions'
import { documentStore } from '../features/document/documentStore'
import { useWizard } from '../features/wizard/wizardContext'
import { FileText, Pencil, Trash2 } from '../components/icons'
import ConfirmDialog from '../components/ConfirmDialog'

function revokeThumbUrls(thumbs: Map<string, string | undefined>): void {
  for (const url of thumbs.values()) {
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
  }
}

type SortMode = 'updated-desc' | 'updated-asc' | 'name-asc'

export default function LibraryPage(): JSX.Element {
  const wizard = useWizard()
  const [query, setQuery] = createSignal('')
  const [sortMode, setSortMode] = createSignal<SortMode>('updated-desc')
  let lastThumbs: Map<string, string | undefined> | null = null
  const [data, { refetch }] = createResource(async () => {
    try {
      const { docs, thumbs } = await loadLibraryData()
      documentStore.hydrateDocuments(docs)
      return { docs, thumbs, error: null as string | null }
    } catch {
      return { docs: [], thumbs: new Map<string, string | undefined>(), error: 'load-failed' as string | null }
    }
  })

  createEffect(() => {
    const d = data()
    if (d && d.thumbs !== lastThumbs) {
      if (lastThumbs) revokeThumbUrls(lastThumbs)
      lastThumbs = d.thumbs
    }
  })
  onCleanup(() => {
    if (lastThumbs) revokeThumbUrls(lastThumbs)
  })

  let wasOpen = false
  createEffect(() => {
    const open = wizard.open()
    if (wasOpen && !open) refetch()
    wasOpen = open
  })

  let autoOpened = false
  createEffect(() => {
    const d = data()
    if (!autoOpened && !data.loading && d && !d.error && d.docs.length === 0) {
      autoOpened = true
      wizard.openNewDocument()
    }
  })

  const [pendingDelete, setPendingDelete] = createSignal<{ id: string; name: string } | null>(null)
  const [renaming, setRenaming] = createSignal<{ id: string; name: string } | null>(null)
  const [actionError, setActionError] = createSignal<string | null>(null)

  createEffect(() => {
    const handler = () => { void refetch() }
    window.addEventListener('docura:data-changed', handler)
    onCleanup(() => window.removeEventListener('docura:data-changed', handler))
  })

  const visibleDocs = createMemo(() => {
    const q = query().trim().toLowerCase()
    const docs = [...(data()?.docs ?? [])]
    docs.sort((a, b) => {
      if (sortMode() === 'name-asc') return a.name.localeCompare(b.name)
      if (sortMode() === 'updated-asc') return a.updatedAt - b.updatedAt
      return b.updatedAt - a.updatedAt
    })
    if (!q) return docs
    return docs.filter((d) => d.name.toLowerCase().includes(q))
  })

  async function confirmDelete() {
    const p = pendingDelete()
    if (!p) return
    try {
      const doc = documentStore.getDocument(p.id) ?? data()?.docs.find(d => d.id === p.id)
      await deleteDocument(p.id, doc?.pageIds ?? [])
      documentStore.removeDocument(p.id)
      setPendingDelete(null)
      setActionError(null)
      refetch()
    } catch (err) {
      console.error('Docura delete error', err)
      setActionError(t('errors.saveFailed'))
    }
  }

  async function confirmRename() {
    const r = renaming()
    if (!r) return
    try {
      const updated = await renameDocumentRecord(r.id, r.name)
      if (updated) documentStore.upsertDocument(updated)
      setRenaming(null)
      setActionError(null)
      refetch()
    } catch (err) {
      console.error('Docura rename error', err)
      setActionError(t('errors.saveFailed'))
    }
  }

  return (
    <section class="flex flex-col gap-6">
      <Show when={actionError()}>
        <p role="alert" class="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{actionError()}</p>
      </Show>

      <Show when={!data.loading && !!data()?.error}>
        <div class="rounded-[20px] border border-[#e2e2e7] bg-[#f4f4f4] p-10 text-center dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]">
          <h2 class="text-[24px] font-medium text-[#191c1f] dark:text-white">{t('library.loadErrorTitle')}</h2>
          <p class="mx-auto mt-3 max-w-xl text-[16px] leading-[1.5] text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('library.loadErrorBody')}</p>
          <button type="button" class="mt-6 inline-flex items-center gap-2 rounded-full bg-[#191c1f] px-5 py-3 text-[14px] font-semibold text-white hover:opacity-90 dark:bg-white dark:text-black" onClick={() => refetch()}>{t('library.retry')}</button>
        </div>
      </Show>

      <Show when={!data.loading && !data()?.error && (data()?.docs ?? []).length === 0}>
        <div class="rounded-[20px] border border-[#e2e2e7] bg-[#f4f4f4] p-10 text-center dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]">
          <h2 class="text-[24px] font-medium text-[#191c1f] dark:text-white">{t('library.emptyTitle')}</h2>
          <p class="mx-auto mt-3 max-w-xl text-[16px] leading-[1.5] text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('library.emptyBody')}</p>
        </div>
      </Show>

      <Show when={!data.loading && !data()?.error && (data()?.docs ?? []).length > 0}>
        <div class="sticky top-0 z-10 -mx-4 flex flex-row items-center gap-3 bg-white/95 px-4 py-3 backdrop-blur-md dark:bg-black/95">
          <input
            type="search"
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
            placeholder={t('library.search')}
            aria-label={t('library.search')}
            class="min-w-0 flex-[2] rounded-xl border border-[#e2e2e7] bg-white px-3 py-2 text-sm text-[#191c1f] outline-none focus:border-[#494fdf] dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a] dark:text-white"
          />
          <select aria-label={t('library.sort')} class="min-w-0 flex-1 rounded-xl border border-[#e2e2e7] bg-white px-3 py-2 text-sm text-[#191c1f] dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a] dark:text-white" value={sortMode()} onChange={(e) => setSortMode(e.currentTarget.value as SortMode)}>
            <option value="updated-desc">{t('library.sort.updated')}</option>
            <option value="updated-asc">{t('library.sort.oldest')}</option>
            <option value="name-asc">{t('library.sort.name')}</option>
          </select>
        </div>
      </Show>

      <Show when={!data.loading && !data()?.error && (data()?.docs ?? []).length > 0 && visibleDocs().length === 0}>
        <p class="text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('library.noResults')}</p>
      </Show>

      <Show when={visibleDocs().length > 0}>
        <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <For each={visibleDocs()}>{(doc) => (
            <li class="overflow-hidden rounded-[20px] border border-[#e2e2e7] bg-white dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]">
              <button type="button" class="block w-full text-left" onClick={() => wizard.openDocument(doc.id)}>
                <Show when={data()?.thumbs.get(doc.id)} fallback={
                  <div class="flex aspect-[4/3] items-center justify-center bg-[#f4f4f4] text-[#8d969e] dark:bg-black">
                    <FileText class="size-10" />
                  </div>
                }>
                  {(url) => <img src={url()} alt={doc.name} class="aspect-[4/3] w-full object-cover" loading="lazy" />}
                </Show>
                <div class="p-4">
                  <div class="text-[18px] font-medium text-[#191c1f] dark:text-white">{doc.name}</div>
                  <div class="mt-2 text-[14px] text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">
                    {doc.pageIds.length === 1 ? t('document.pages.one') : t('document.pages.other', { n: String(doc.pageIds.length) })} · {new Date(doc.updatedAt).toLocaleString()}
                  </div>
                </div>
              </button>
              <div class="flex gap-2 px-4 pb-4">
                <button type="button" class="inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-semibold text-[#505a63] hover:bg-[#f4f4f4] dark:text-[rgba(255,255,255,0.72)] dark:hover:bg-black" aria-label={t('library.rename')} title={t('library.rename')} onClick={() => setRenaming({ id: doc.id, name: doc.name })}><Pencil class="size-4" />{t('library.rename')}</button>
                <button type="button" class="inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-semibold text-[#505a63] hover:bg-[#f4f4f4] dark:text-[rgba(255,255,255,0.72)] dark:hover:bg-black" onClick={() => setPendingDelete({ id: doc.id, name: doc.name })}><Trash2 class="size-4" />{t('document.delete')}</button>
              </div>
            </li>
          )}</For>
        </ul>
      </Show>
      <ConfirmDialog
        open={!!pendingDelete()}
        title={t('document.delete')}
        message={pendingDelete() ? `${t('document.confirmDelete')} "${pendingDelete()!.name}"?` : ''}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
      <Show when={!!renaming()}>
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" tabIndex={-1} onClick={(e) => { if (e.target === e.currentTarget) setRenaming(null) }} onKeyDown={(e) => { if (e.key === 'Escape') setRenaming(null) }}>
          <div role="dialog" aria-modal="true" aria-label={t('library.rename')} class="w-full max-w-md rounded-[20px] border border-[#e2e2e7] bg-white p-5 shadow-2xl dark:border-[rgba(255,255,255,0.12)] dark:bg-[#16181a]">
            <h2 class="text-base font-semibold text-[#191c1f] dark:text-white">{t('library.rename')}</h2>
            <label class="mt-3 block text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]" for="rename-doc">{t('document.name')}</label>
            <input id="rename-doc" type="text" class="mt-1 w-full rounded-xl border border-[#e2e2e7] bg-white px-3 py-2 text-[#191c1f] outline-none focus:border-[#494fdf] dark:border-[rgba(255,255,255,0.12)] dark:bg-black dark:text-white" value={renaming()!.name} onInput={(e) => setRenaming({ ...renaming()!, name: e.currentTarget.value })} />
            <div class="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" class="btn btn-outline" onClick={() => setRenaming(null)}>{t('nav.close')}</button>
              <button type="button" class="btn btn-primary" onClick={() => void confirmRename()}>{t('wizard.finish')}</button>
            </div>
          </div>
        </div>
      </Show>

    </section>
  )
}
