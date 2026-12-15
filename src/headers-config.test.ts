/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('static hosting headers config', () => {
  it('defines baseline response headers for all routes', () => {
    const headers = readFileSync(resolve(process.cwd(), 'public/_headers'), 'utf8')
    expect(headers).toContain('/*')
    expect(headers).toContain('X-Content-Type-Options: nosniff')
    expect(headers).toContain('Referrer-Policy: strict-origin-when-cross-origin')
    expect(headers).toContain('X-Frame-Options: DENY')
    expect(headers).toContain('Permissions-Policy:')
    expect(headers).toContain('Content-Security-Policy:')
    expect(headers).toContain("default-src 'self'")
  })
})
