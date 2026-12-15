export function installGlobalErrorHandlers(): () => void {
  const onError = (event: ErrorEvent) => {
    console.error('[Docura] Unhandled error', event.error ?? event.message)
  }
  const onRejection = (event: PromiseRejectionEvent) => {
    console.error('[Docura] Unhandled promise rejection', event.reason)
  }
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)
  return () => {
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onRejection)
  }
}
