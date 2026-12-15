import { createContext, createSignal, useContext, type JSX, type ParentProps } from 'solid-js'
import type { OriginalImage } from '../../models/image'
import type { PageDraft } from '../detection/types'
import { loadEditPageData, loadWizardDocumentName } from './wizardLoaders'
import { createWizardState, type WizardMode, type WizardSource, type WizardState } from './wizardState'

export interface WizardContextType {
  state: () => WizardState
  open: () => boolean
  mode: () => WizardMode
  source: () => WizardSource
  openedFromLibrary: () => boolean
  targetDocumentId: () => string | null
  pendingNewDocId: () => string | null
  pendingNewDocName: () => string
  currentImage: () => OriginalImage | null
  currentDraft: () => PageDraft | null
  loadError: () => string | null
  openNewDocument: () => void
  openDocument: (id: string) => void
  openAddPage: (docId: string) => void
  setSource: (source: WizardSource) => void
  openEditPage: (docId: string, imageId: string) => void
  close: () => void
  setState: (s: WizardState) => void
  setCurrentImage: (img: OriginalImage | null) => void
  setCurrentDraft: (draft: PageDraft | null) => void
  setTargetDocumentId: (id: string | null) => void
  setPendingNewDoc: (id: string, name: string) => void
}

const WizardContext = createContext<WizardContextType>()

export function WizardProvider(props: ParentProps): JSX.Element {
  const [open, setOpen] = createSignal(false)
  const [state, setState] = createSignal<WizardState>(createWizardState({ mode: 'new-document', source: 'camera' }))
  const [mode, setMode] = createSignal<WizardMode>('new-document')
  const [source, setSource] = createSignal<WizardSource>('camera')
  const [openedFromLibrary, setOpenedFromLibrary] = createSignal(false)
  const [targetDocumentId, setTargetDocumentId] = createSignal<string | null>(null)
  const [pendingNewDocId, setPendingNewDocId] = createSignal<string | null>(null)
  const [pendingNewDocName, setPendingNewDocName] = createSignal('')
  const [currentImage, setCurrentImage] = createSignal<OriginalImage | null>(null)
  const [currentDraft, setCurrentDraft] = createSignal<PageDraft | null>(null)
  const [loadError, setLoadError] = createSignal<string | null>(null)

  function resetTransient() {
    setCurrentImage(null)
    setCurrentDraft(null)
    setLoadError(null)
  }

  const api: WizardContextType = {
    state,
    open,
    mode,
    source,
    openedFromLibrary,
    targetDocumentId,
    pendingNewDocId,
    pendingNewDocName,
    currentImage,
    currentDraft,
    loadError,
    openNewDocument: () => {
      resetTransient()
      setMode('new-document')
      setSource('camera')
      setTargetDocumentId(null)
      setPendingNewDocId(null)
      setPendingNewDocName('')
      setOpenedFromLibrary(false)
      setState(createWizardState({ mode: 'new-document', source: 'camera' }))
      setOpen(true)
    },
    openDocument: (id) => {
      resetTransient()
      setMode('add-page')
      setSource('camera')
      setTargetDocumentId(id)
      setPendingNewDocId(null)
      setPendingNewDocName('')
      setOpenedFromLibrary(true)
      setState({ step: 3, maxVisited: 3, mode: 'add-page', source: 'camera', docId: id })
      setOpen(true)
      void loadWizardDocumentName(id)
        .then((name) => { if (name) setPendingNewDocName(name) })
        .catch((err) => { console.error('Docura wizard load error', err); setLoadError('load-failed') })
    },
    openAddPage: (docId) => {
      resetTransient()
      setMode('add-page')
      setSource('camera')
      setTargetDocumentId(docId)
      setPendingNewDocId(null)
      setPendingNewDocName('')
      setOpenedFromLibrary(false)
      setState({ step: 0, maxVisited: 3, mode: 'add-page', source: 'camera', docId })
      setOpen(true)
      void loadWizardDocumentName(docId)
        .then((name) => { if (name) setPendingNewDocName(name) })
        .catch((err) => { console.error('Docura wizard load error', err); setLoadError('load-failed') })
    },
    setSource,
    openEditPage: (docId, imageId) => {
      resetTransient()
      setMode('edit-page')
      setSource('camera')
      setTargetDocumentId(docId)
      setPendingNewDocId(null)
      setPendingNewDocName('')
      setOpenedFromLibrary(false)
      setState({ step: 2, maxVisited: 2, mode: 'edit-page', source: 'camera', docId })
      setOpen(true)
      void loadEditPageData(docId, imageId)
        .then(({ image, draft, docName }) => {
          if (image) setCurrentImage(image)
          if (draft) setCurrentDraft(draft)
          if (docName) setPendingNewDocName(docName)
          if (!image) setLoadError('load-failed')
        })
        .catch((err) => { console.error('Docura wizard load error', err); setLoadError('load-failed') })
    },
    close: () => { setOpen(false); resetTransient() },
    setState,
    setCurrentImage,
    setCurrentDraft,
    setTargetDocumentId,
    setPendingNewDoc: (id, name) => { setPendingNewDocId(id); setPendingNewDocName(name) },
  }

  return <WizardContext.Provider value={api}>{props.children}</WizardContext.Provider>
}

export function useWizard(): WizardContextType {
  const ctx = useContext(WizardContext)
  if (!ctx) throw new Error('useWizard must be used within WizardProvider')
  return ctx
}
