import { Show, createEffect, createSignal, onCleanup, type JSX } from 'solid-js'
import { t } from '../../i18n/index'
import { useWizard } from './wizardContext'
import { nextStep } from './wizardState'
import { originalImageFromBlob } from '../capture/captureImage'
import { cameraErrorMessageKey } from '../capture/captureImage'
import { preloadDetection } from '../../services/document-detection.service'
import { persistImage } from '../../services/db'
import DetectionEditor from '../detection/DetectionEditor'
import ProcessingEditor from '../processing/ProcessingEditor'
import WizardCaptureStep from './WizardCaptureStep'
import WizardDocumentStep from './WizardDocumentStep'
import { createCameraFlow } from './useCameraFlow'
import { createWizardExport } from './useWizardExport'
import { createWizardDocumentActions } from './useWizardDocumentActions'
import { createWizardStepActions } from './useWizardStepActions'
import { ArrowLeft, ArrowRight, Check, X } from '../../components/icons'
import ConfirmDialog from '../../components/ConfirmDialog'
import { processingStore } from '../processing/processingStore'
import type { ProcessingSettings } from '../../models/processing'
import type { OriginalImage } from '../../models/image'

const stepTitles = ['wizard.capture', 'wizard.detect', 'wizard.process', 'wizard.document']

export default function WizardModal(): JSX.Element {
  const wizard = useWizard()
  let dialogRef: HTMLDialogElement | undefined
  let videoRef: HTMLVideoElement | undefined
  let fileInputRef: HTMLInputElement | undefined

  const camera = createCameraFlow({
    getVideoRef: () => videoRef,
    t,
    persistImage,
    onImageReady: (image) => {
      wizard.setCurrentImage(image)
      goNext()
    },
  })
  const { cameraStatus, cameraError, stream, devices, canTorch, torchOn, captureMode, setCaptureMode, setCameraError, stopCurrentCamera } = camera

  const [persistError, setPersistError] = createSignal<string | null>(null)
  function reportPersistError(err: unknown): void {
    console.error('Docura persistence error', err)
    setPersistError(t('errors.saveFailed'))
  }
  function goNext() {
    wizard.setState(nextStep(wizard.state()))
  }
  const { exportMenu, setExportMenu, exporting, shareFeedback, setShareFeedback, exportOptions, setExportOptions, pendingPdfAction, setPendingPdfAction, handleExport, handleShare, handleDownloadPage, handleSharePage } = createWizardExport({
    getTargetDocumentId: () => wizard.targetDocumentId(),
    getPendingNewDocName: () => wizard.pendingNewDocName(),
    reportPersistError,
  })
  const {
    docPages, docPagesLoading, docPagesError, refetchDocPages,
    dragIndex, setDragIndex, dragOverIndex, setDragOverIndex,
    pendingRemovePage, setPendingRemovePage,
    confirmRemovePage, handleReorder, handleRename, handleProcessDone: rawHandleProcessDone,
  } = createWizardDocumentActions({
    wizard,
    getCurrentImage: () => wizard.currentImage(),
    getCurrentDraft: () => wizard.currentDraft(),
    goNext,
    setCaptureMode,
    reportPersistError,
  })
  const [lastProcessingSettings, setLastProcessingSettings] = createSignal<ProcessingSettings | null>(null)
  const [importQueue, setImportQueue] = createSignal<OriginalImage[]>([])
  async function handleProcessDone(options?: { scanNext?: boolean }) {
    const img = wizard.currentImage()
    const queue = importQueue()
    const hasBatchNext = queue.length > 0 && wizard.mode() !== 'edit-page'
    await rawHandleProcessDone(options?.scanNext || hasBatchNext ? { scanNext: true } : undefined)
    if (img && wizard.mode() !== 'edit-page') {
      const p = processingStore.getPage(img.id)
      if (p?.settings) setLastProcessingSettings({ ...p.settings })
    }
    if (hasBatchNext) {
      const [nextImg, ...rest] = queue
      if (nextImg) {
        setImportQueue(rest)
        const docId = wizard.targetDocumentId() ?? undefined
        wizard.setCurrentImage(nextImg)
        wizard.setCurrentDraft(null)
        wizard.setState({ step: 1, maxVisited: 3, mode: 'add-page', source: 'import', docId })
      }
    }
  }
  const {
    setDetectState,
    registerSaveAction,
    handleRotate, closeWizard, goBack, handleNext, handleSaveAndScanNext, handleRetake,
    canNext,
  } = createWizardStepActions({
    wizard,
    stopCurrentCamera,
    setCaptureMode,
    goNext,
    refetchDocPages,
    handleProcessDone,
    reportPersistError,
  })

  function pageIndexFromPoint(clientX: number, clientY: number): number | null {
    const el = document.elementFromPoint(clientX, clientY) as HTMLElement | null
    const li = el?.closest?.('[data-page-index]') as HTMLElement | null
    if (!li) return null
    const v = Number(li.dataset.pageIndex)
    return Number.isFinite(v) ? v : null
  }

  function handleGripPointerDown(e: PointerEvent, index: number) {
    e.preventDefault()
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    setDragIndex(index)
    setDragOverIndex(index)
  }
  function handleGripPointerMove(e: PointerEvent) {
    if (dragIndex() === null) return
    const over = pageIndexFromPoint(e.clientX, e.clientY)
    if (over !== null) setDragOverIndex(over)
  }
  async function handleGripPointerUp(_e: PointerEvent) {
    const from = dragIndex()
    const to = dragOverIndex()
    setDragIndex(null)
    setDragOverIndex(null)
    if (from !== null && to !== null && from !== to) await handleReorder(from, to)
  }

  let wasOpen = false
  createEffect(() => {
    const isOpen = wizard.open()
    if (isOpen && !wasOpen) {
      dialogRef?.showModal?.()
      preloadDetection()
      if (wizard.state().step === 0) setCaptureMode('choose')
    }
    if (!isOpen && wasOpen) {
      stopCurrentCamera()
      setImportQueue([])
      dialogRef?.close?.()
    }
    wasOpen = isOpen
  })

  async function choosePhoto() {
    wizard.setSource('camera')
    await camera.choosePhoto()
  }

  function chooseImport() {
    wizard.setSource('import')
    fileInputRef?.click()
  }

  async function handleImportFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    const files = Array.from(input.files ?? [])
    if (files.length === 0) return
    setCameraError(null)
    try {
      const images = []
      for (const file of files) {
        const image = await originalImageFromBlob(file, 'import', file.name || 'import.jpg')
        await persistImage(image)
        images.push(image)
      }
      input.value = ''
      setCaptureMode('choose')
      const [first, ...rest] = images
      if (!first) return
      setImportQueue(rest)
      wizard.setCurrentImage(first)
      goNext()
    } catch (err) {
      setCameraError(t(cameraErrorMessageKey(err)))
      input.value = ''
    }
  }

  const { handleCapturePhoto, handleSwitchCamera, handleTorch } = camera


  const showNext = () => wizard.state().step === 1 || wizard.state().step === 2
  const title = () => t(stepTitles[wizard.state().step] ?? 'app.name')
  const nextLabel = () => wizard.state().step === 1 ? t('wizard.next.detect') : wizard.state().step === 2 ? t('wizard.next.process') : t('wizard.next')
  const steps = [
    { key: 'wizard.capture', n: 0 },
    { key: 'wizard.detect', n: 1 },
    { key: 'wizard.process', n: 2 },
    { key: 'wizard.document', n: 3 },
  ] as const

  const [pendingCloseConfirm, setPendingCloseConfirm] = createSignal(false)
  function hasUnsavedWork(): boolean {
    const step = wizard.state().step
    if (step === 3) return false
    if (wizard.currentImage()) return true
    return captureMode() === 'camera' || cameraStatus() === 'starting' || cameraStatus() === 'active' || cameraStatus() === 'capturing'
  }
  async function requestClose(): Promise<void> {
    if (pendingCloseConfirm()) return
    if (hasUnsavedWork()) {
      setPendingCloseConfirm(true)
      return
    }
    await closeWizard(wizard.state().step !== 3)
  }
  function handleDialogCancel(e: Event): void {
    e.preventDefault()
    if (pendingPdfAction() !== null) {
      setPendingPdfAction(null)
      return
    }
    const menu = exportMenu()
    if (menu !== null) {
      setExportMenu(null)
      const btnId = menu === 'export' ? 'doc-export-btn' : 'doc-share-btn'
      document.getElementById(btnId)?.focus()
      return
    }
    void requestClose()
  }

  onCleanup(() => stopCurrentCamera())

  return (
    <dialog ref={dialogRef} onCancel={handleDialogCancel} class="fixed inset-0 z-50 m-0 h-full w-full max-h-none max-w-none bg-white p-0 text-[#191c1f] dark:bg-black dark:text-white backdrop:bg-black/70">
      <Show when={wizard.open()}>
        <div class="flex h-full flex-col">
          <header class="border-b border-[#e2e2e7] bg-white px-4 py-3 dark:border-[rgba(255,255,255,0.12)] dark:bg-black">
            <div class="flex items-center justify-between gap-2">
              <div>
                <p class="text-sm text-[#505a63] dark:text-[rgba(255,255,255,0.72)]">{t('wizard.stepOf', { current: String(wizard.state().step + 1), total: '4' })} · {title()}</p>
                <h2 class="text-lg font-semibold">{wizard.pendingNewDocName() || t('wizard.newDocument')}</h2>
              </div>
              <button type="button" class="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#f4f4f4] dark:hover:bg-[#16181a]" onClick={() => void requestClose()} aria-label={t('nav.close')}><X class="size-5" /></button>
            </div>
            <ol class="mt-3 flex items-center gap-2 text-xs" aria-label={t('wizard.stepOf', { current: String(wizard.state().step + 1), total: '4' })}>
              {steps.map((s, i) => (
                <li class="flex items-center gap-2">
                  <span class={`inline-flex items-center gap-1 rounded-full px-2 py-1 ${wizard.state().step === s.n ? 'bg-[#191c1f] text-white dark:bg-white dark:text-black' : wizard.state().maxVisited >= s.n ? 'bg-[#e9eaee] text-[#191c1f] dark:bg-[#2a2d31] dark:text-white' : 'text-[#8d969e] dark:text-[rgba(255,255,255,0.45)]'}`}>
                    <span class="font-semibold">{s.n + 1}</span>
                    <span class="hidden sm:inline">{t(s.key)}</span>
                  </span>
                  {i < steps.length - 1 ? <span class="text-[#c7ccd1] dark:text-[rgba(255,255,255,0.2)]">/</span> : null}
                </li>
              ))}
            </ol>
          </header>

          <div class={`min-h-0 flex-1 p-4 ${(wizard.state().step === 2 || (wizard.state().step === 0 && captureMode() === 'camera')) ? 'overflow-hidden flex flex-col' : 'overflow-y-auto'}`}>
            <Show when={persistError() || (typeof wizard.loadError === 'function' ? wizard.loadError() : null)}>
              <p role="alert" class="mx-auto mb-4 max-w-4xl rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{persistError() || t('library.loadErrorTitle')}</p>
            </Show>
            <Show when={wizard.state().step === 0}>
              <WizardCaptureStep
                captureMode={captureMode}
                setCaptureMode={setCaptureMode}
                choosePhoto={choosePhoto}
                chooseImport={chooseImport}
                handleImportFile={handleImportFile}
                videoRef={(el) => { videoRef = el }}
                cameraStatus={cameraStatus}
                cameraError={cameraError}
                stream={stream}
                devices={devices}
                canTorch={canTorch}
                torchOn={torchOn}
                handleCapturePhoto={handleCapturePhoto}
                handleSwitchCamera={handleSwitchCamera}
                handleTorch={handleTorch}
                stopCurrentCamera={stopCurrentCamera}
                fileInputRef={(el) => { fileInputRef = el }}
              />
            </Show>

            <Show when={wizard.state().step === 1 && wizard.currentImage()}>
              <div class="mx-auto max-w-5xl">
                <DetectionEditor
                  image={wizard.currentImage()!}
                  initialCorners={wizard.currentDraft()?.corners ?? null}
                  onRotate={(dir) => void handleRotate(dir)}
                  onRetake={wizard.mode() === 'edit-page' ? undefined : () => void handleRetake()}
                  onChange={(s) => setDetectState(s)}
                  bare
                />
              </div>
            </Show>

            <Show when={wizard.state().step === 2 && wizard.currentImage() && wizard.currentDraft()}>
              <div class="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col">
                <ProcessingEditor
                  image={wizard.currentImage()!}
                  corners={wizard.currentDraft()!.corners}
                  onDone={() => void handleProcessDone()}
                  showActions={false}
                  registerSaveAction={registerSaveAction}
                  initialSettings={lastProcessingSettings() ?? undefined}
                  bare
                />
              </div>
            </Show>

            <Show when={wizard.state().step === 3}>
              <WizardDocumentStep
                pendingNewDocName={() => wizard.pendingNewDocName()}
                targetDocumentId={() => wizard.targetDocumentId()}
                setPendingNewDoc={(id, name) => wizard.setPendingNewDoc(id, name)}
                handleRename={handleRename}
                openAddPage={(docId) => wizard.openAddPage(docId)}
                setCaptureMode={(mode) => setCaptureMode(mode)}
                docPages={docPages}
                loading={docPagesLoading}
                loadError={docPagesError}
                exporting={exporting}
                exportMenu={exportMenu}
                setExportMenu={setExportMenu}
                shareFeedback={shareFeedback}
                setShareFeedback={setShareFeedback}
                exportOptions={exportOptions}
                setExportOptions={setExportOptions}
                pendingPdfAction={pendingPdfAction}
                setPendingPdfAction={setPendingPdfAction}
                handleExport={handleExport}
                handleShare={handleShare}
                handleDownloadPage={handleDownloadPage}
                handleSharePage={handleSharePage}
                openEditPage={(docId, imageId) => wizard.openEditPage(docId, imageId)}
                dragIndex={dragIndex}
                dragOverIndex={dragOverIndex}
                setDragIndex={setDragIndex}
                setDragOverIndex={setDragOverIndex}
                handleReorder={handleReorder}
                handleGripPointerDown={handleGripPointerDown}
                handleGripPointerMove={handleGripPointerMove}
                handleGripPointerUp={handleGripPointerUp}
                setPendingRemovePage={setPendingRemovePage}
              />
            </Show>
          </div>

          <footer class="flex items-center justify-between border-t border-[#e2e2e7] bg-white px-4 py-3 dark:border-[rgba(255,255,255,0.12)] dark:bg-black">
            <Show when={!((wizard.state().step === 3 && wizard.openedFromLibrary()) || (wizard.state().step === 1 && wizard.mode() === 'edit-page') || (wizard.state().step === 0 && !(wizard.mode() === 'add-page' && wizard.state().docId)))} fallback={<div class="w-[88px]" />}>
              <button type="button" class="btn btn-outline inline-flex items-center gap-2" onClick={() => void goBack()}>
                <ArrowLeft class="size-4" />
                {t('processing.back')}
              </button>
            </Show>
            <div />
            <Show when={showNext()}>
              <div class="flex items-center gap-2">
                <Show when={wizard.state().step === 2 && wizard.mode() !== 'edit-page'}>
                  <button type="button" class="btn btn-outline inline-flex items-center gap-2" disabled={!canNext()} onClick={() => void handleSaveAndScanNext()}>
                    {t('wizard.saveAndScanNext')}
                  </button>
                </Show>
                <button type="button" class="btn btn-primary inline-flex items-center gap-2" disabled={!canNext()} onClick={() => void handleNext()}>
                  {nextLabel()}
                  <ArrowRight class="size-4" />
                </button>
              </div>
            </Show>
            <Show when={wizard.state().step === 3}>
              <button type="button" class="btn btn-primary inline-flex items-center gap-2" onClick={() => { void (async () => { await handleRename(wizard.pendingNewDocName()); await closeWizard(false) })() }}>
                <Check class="size-4" />
                {t('wizard.finish')}
              </button>
            </Show>
            <Show when={!showNext() && wizard.state().step !== 3}>
              <div class="w-[88px]" />
            </Show>
          </footer>
        </div>
      </Show>
      <ConfirmDialog
        open={!!pendingRemovePage()}
        title={t('document.delete')}
        message={t('wizard.confirmRemovePage')}
        onConfirm={() => void confirmRemovePage()}
        onCancel={() => setPendingRemovePage(null)}
      />
      <ConfirmDialog
        open={pendingCloseConfirm()}
        title={t('wizard.discardScanTitle')}
        message={t('wizard.discardScanMessage')}
        confirmLabel={t('wizard.discardScan')}
        cancelLabel={t('wizard.keepEditing')}
        onConfirm={() => { setPendingCloseConfirm(false); void closeWizard(true) }}
        onCancel={() => setPendingCloseConfirm(false)}
      />
    </dialog>
  )
}
