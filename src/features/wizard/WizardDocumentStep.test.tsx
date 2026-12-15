import { describe, it, expect } from 'vitest'
import { render, screen } from '@solidjs/testing-library'
import WizardDocumentStep from './WizardDocumentStep'

describe('WizardDocumentStep (safety net)', () => {
  it('shows empty state when there are no pages', () => {
    render(() => (
      <WizardDocumentStep
        pendingNewDocName={() => 'Doc'}
        targetDocumentId={() => 'doc-1'}
        setPendingNewDoc={() => {}}
        handleRename={() => {}}
        openAddPage={() => {}}
        setCaptureMode={() => {}}
        docPages={() => []}
        exporting={() => null}
        exportMenu={() => null}
        setExportMenu={() => {}}
        handleExport={() => {}}
        handleShare={() => {}}
        openEditPage={() => {}}
        dragIndex={() => null}
        dragOverIndex={() => null}
        setDragIndex={() => {}}
        setDragOverIndex={() => {}}
        handleReorder={() => {}}
        handleGripPointerDown={() => {}}
        handleGripPointerMove={() => {}}
        handleGripPointerUp={() => {}}
        setPendingRemovePage={() => {}}
      />
    ))

    expect(screen.getByText('No documents yet')).toBeTruthy()
  })

  it('shows load error instead of empty state when pages fail to load', () => {
    render(() => (
      <WizardDocumentStep
        pendingNewDocName={() => 'Doc'}
        targetDocumentId={() => 'doc-1'}
        setPendingNewDoc={() => {}}
        handleRename={() => {}}
        openAddPage={() => {}}
        setCaptureMode={() => {}}
        docPages={() => undefined}
        loading={() => false}
        loadError={() => new Error('db failed')}
        exporting={() => null}
        exportMenu={() => null}
        setExportMenu={() => {}}
        handleExport={() => {}}
        handleShare={() => {}}
        openEditPage={() => {}}
        dragIndex={() => null}
        dragOverIndex={() => null}
        setDragIndex={() => {}}
        setDragOverIndex={() => {}}
        handleReorder={() => {}}
        handleGripPointerDown={() => {}}
        handleGripPointerMove={() => {}}
        handleGripPointerUp={() => {}}
        setPendingRemovePage={() => {}}
      />
    ))

    expect(screen.getByRole('alert').textContent).toContain("Couldn't load documents")
    expect(screen.queryByText('No documents yet')).toBeNull()
  })
})
