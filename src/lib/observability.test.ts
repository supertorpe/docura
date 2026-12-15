import { describe, expect, it, vi } from 'vitest'
import { installGlobalErrorHandlers } from './observability'

describe('installGlobalErrorHandlers', () => {
  it('logs unhandled errors and rejections until cleaned up', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const addSpy = vi.spyOn(window, 'addEventListener')
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    const cleanup = installGlobalErrorHandlers()

    expect(addSpy).toHaveBeenCalledWith('error', expect.any(Function))
    expect(addSpy).toHaveBeenCalledWith('unhandledrejection', expect.any(Function))

    const err = new Error('boom')
    window.dispatchEvent(new ErrorEvent('error', { error: err, message: 'boom' }))
    expect(errorSpy).toHaveBeenCalledWith('[Docura] Unhandled error', err)

    const reason = new Error('reject')
    const p = Promise.reject(reason)
    window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection', { promise: p, reason }))
    expect(errorSpy).toHaveBeenCalledWith('[Docura] Unhandled promise rejection', reason)
    p.catch(() => {})

    cleanup()
    expect(removeSpy).toHaveBeenCalledWith('error', expect.any(Function))
    expect(removeSpy).toHaveBeenCalledWith('unhandledrejection', expect.any(Function))

    errorSpy.mockRestore()
    addSpy.mockRestore()
    removeSpy.mockRestore()
  })
})
