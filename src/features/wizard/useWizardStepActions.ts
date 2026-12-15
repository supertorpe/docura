import { createSignal } from 'solid-js'
import { backAction, goTo } from './wizardState'
import { deletePersistedImage, persistDraft, persistImage } from '../../services/db'
import { rotateImageBlob, rotateQuad } from '../detection/rotation'
import { clampQuadToImage, defaultCorners } from './wizardHelpers'
import type { OriginalImage } from '../../models/image'
import type { PageDraft, Quad } from '../detection/types'
import type { WizardContextType } from './wizardContext'

type DetectState = { corners: Quad; valid: boolean; source: 'detected' | 'manual'; detection: any } | null

export function createWizardStepActions(opts: {
  wizard: WizardContextType
  stopCurrentCamera: () => void
  setCaptureMode: (mode: 'choose' | 'camera') => void
  goNext: () => void
  refetchDocPages: () => void
  handleProcessDone: (options?: { scanNext?: boolean }) => Promise<void>
  reportPersistError: (err: unknown) => void
}) {
  const wizard = opts.wizard
  const [detectState, setDetectState] = createSignal<DetectState>(null)
  let saveProcessingAction: (() => Promise<boolean>) | null = null

  function registerSaveAction(fn: () => Promise<boolean>) {
    saveProcessingAction = fn
  }

  async function handleDetectAcceptCurrent() {
    const img = wizard.currentImage()
    const ds = detectState()
    if (!img || !ds || !ds.valid) return
    const draft: PageDraft = { imageId: img.id, corners: ds.corners, detection: ds.detection, source: ds.source }
    try {
      if (wizard.mode() !== 'edit-page') {
        await persistDraft(draft)
      }
      wizard.setCurrentDraft(draft)
      opts.goNext()
    } catch (err) {
      opts.reportPersistError(err)
    }
  }

  async function handleRotate(direction: 'cw' | 'ccw') {
    const img = wizard.currentImage()
    if (!img) return
    const rotated = await rotateImageBlob(img.blob, direction)
    const oldDraft = wizard.currentDraft()
    const baseQuad = (detectState()?.corners ?? oldDraft?.corners ?? defaultCorners(img.width, img.height))
    let remapped = rotateQuad(baseQuad, img.width, img.height, direction).quad as Quad
    remapped = clampQuadToImage(remapped, rotated.width, rotated.height)
    const nextImg: OriginalImage = { ...img, blob: rotated.blob, width: rotated.width, height: rotated.height, objectUrl: URL.createObjectURL(rotated.blob) }
    const nextDraft: PageDraft = { imageId: img.id, corners: remapped, detection: oldDraft?.detection ?? null, source: 'manual' }
    if (wizard.mode() !== 'edit-page') {
      try {
        await persistImage(nextImg)
      } catch (err) {
        URL.revokeObjectURL(nextImg.objectUrl)
        opts.reportPersistError(err)
        return
      }
    }
    URL.revokeObjectURL(img.objectUrl)
    wizard.setCurrentImage(nextImg)
    wizard.setCurrentDraft(nextDraft)
    setDetectState({ corners: remapped, valid: true, source: 'manual', detection: oldDraft?.detection ?? null })
  }

  async function closeWizard(discardTransient: boolean) {
    opts.stopCurrentCamera()
    opts.setCaptureMode('choose')
    if (discardTransient && wizard.state().step !== 3) {
      const img = wizard.currentImage()
      const mode = wizard.mode()
      if (img && mode !== 'edit-page') {
        URL.revokeObjectURL(img.objectUrl)
        await deletePersistedImage(img.id).catch(opts.reportPersistError)
      }
    }
    wizard.close()
  }

  async function goBack() {
    const s = wizard.state()
    if (s.step === 3) {
      if (wizard.openedFromLibrary()) { await closeWizard(false); return }
      wizard.setState(goTo(wizard.state(), 2))
      return
    }
    const action = backAction(wizard.state())
    if (action === 'close') { await closeWizard(true); return }
    if (wizard.state().step === 1 && wizard.mode() !== 'edit-page') {
      const img = wizard.currentImage()
      if (img) { URL.revokeObjectURL(img.objectUrl); await deletePersistedImage(img.id).catch(opts.reportPersistError); wizard.setCurrentImage(null); wizard.setCurrentDraft(null) }
    }
    opts.stopCurrentCamera()
    wizard.setState(goTo(wizard.state(), action.step))
    if (action.step === 0) { opts.setCaptureMode('choose') }
    if (action.step === 3) { opts.setCaptureMode('choose'); opts.refetchDocPages() }
  }

  async function handleNext() {
    const step = wizard.state().step
    try {
      if (step === 1) {
        await handleDetectAcceptCurrent()
        return
      }
      if (step === 2) {
        const save = saveProcessingAction
        if (!save) return
        const saved = await save()
        if (saved === false) return
        await opts.handleProcessDone()
        return
      }
    } catch (err) {
      opts.reportPersistError(err)
    }
  }

  async function handleSaveAndScanNext() {
    if (wizard.state().step !== 2) return
    try {
      const save = saveProcessingAction
      if (!save) return
      const saved = await save()
      if (saved === false) return
      await opts.handleProcessDone({ scanNext: true })
    } catch (err) {
      opts.reportPersistError(err)
    }
  }

  async function handleRetake() {
    if (wizard.state().step !== 1) return
    const img = wizard.currentImage()
    if (img && wizard.mode() !== 'edit-page') {
      URL.revokeObjectURL(img.objectUrl)
      await deletePersistedImage(img.id).catch(opts.reportPersistError)
      wizard.setCurrentImage(null)
      wizard.setCurrentDraft(null)
    }
    opts.stopCurrentCamera()
    wizard.setState(goTo(wizard.state(), 0 as any))
    opts.setCaptureMode('choose')
  }

  function canNext() {
    const step = wizard.state().step
    if (step === 1) return !!detectState()?.valid
    if (step === 2) return !!wizard.currentImage() && !!wizard.currentDraft()
    return false
  }

  return {
    detectState, setDetectState,
    registerSaveAction,
    handleDetectAcceptCurrent, handleRotate, closeWizard, goBack, handleNext, handleSaveAndScanNext, handleRetake,
    canNext,
  }
}
