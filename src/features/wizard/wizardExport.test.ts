import { describe, expect, it } from 'vitest'
import { assembleExportPages, exportFileName } from './wizardExport'

const img = (id: string) => ({ id, blob: new Blob(['x']), mimeType: 'image/jpeg', width: 10, height: 10, name: id, source: 'import' as const, createdAt: 1, objectUrl: `blob:${id}` })

describe('wizardExport', () => {
  it('assembles export pages in document page order with matching draft/processing', () => {
    const doc = { id: 'd1', name: 'Doc', pageIds: ['p2', 'p1'], createdAt: 1, updatedAt: 1 }
    const images = [img('p1'), img('p2')]
    const drafts = [{ imageId: 'p1', corners: [{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}] as any, source: 'manual' as const }]
    const processing = [{ imageId: 'p2', settings: { filter: 'original' as const, rotation: 0 as const, adjustments: { brightness: 0, contrast: 0 } } }]

    const pages = assembleExportPages(doc as any, images as any, drafts as any, processing as any)
    expect(pages.map(p => p.image.id)).toEqual(['p2', 'p1'])
    expect(pages[0].processed?.imageId).toBe('p2')
    expect(pages[1].draft?.imageId).toBe('p1')
  })

  it('skips missing images and returns empty when doc is missing', () => {
    const doc = { id: 'd1', name: 'Doc', pageIds: ['p1', 'missing'], createdAt: 1, updatedAt: 1 }
    const pages = assembleExportPages(doc as any, [img('p1')] as any, [], [])
    expect(pages.map(p => p.image.id)).toEqual(['p1'])
    expect(assembleExportPages(undefined, [img('p1')] as any, [], [])).toEqual([])
  })

  it('builds export file names from blob type', () => {
    expect(exportFileName('doc', 0, new Blob(['x'], { type: 'image/png' }))).toBe('doc-1.png')
    expect(exportFileName('doc', 2, new Blob(['x'], { type: 'image/jpeg' }))).toBe('doc-3.jpg')
  })
})
