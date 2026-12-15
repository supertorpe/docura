import { createSignal } from 'solid-js'
import type { ProcessedPage } from './types'

const [pages, setPages] = createSignal<ProcessedPage[]>([])

function getPage(imageId: string): ProcessedPage | undefined {
  return pages().find((p) => p.imageId === imageId)
}

function setPage(page: ProcessedPage): void {
  setPages((prev) => {
    const idx = prev.findIndex((p) => p.imageId === page.imageId)
    if (idx === -1) return [...prev, page]
    const next = [...prev]
    next[idx] = page
    return next
  })
}

function removePage(imageId: string): void {
  setPages((prev) => prev.filter((p) => p.imageId !== imageId))
}

function clearPages(): void {
  setPages([])
}

function hydrate(items: ProcessedPage[]): void {
  setPages(items)
}

function reset(): void {
  setPages([])
}

export const processingStore = {
  pages,
  getPage,
  setPage,
  removePage,
  clearPages,
  hydrate,
  reset,
}
