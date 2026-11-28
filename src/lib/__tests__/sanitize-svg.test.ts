import { describe, expect, it } from 'vitest'
import { sanitizeSVG } from '@/lib/utils'

describe('sanitizeSVG on the server', () => {
  // No DOM here, so markup cannot be cleaned: it must not be emitted at all.
  it('never returns stored markup in server-rendered output', () => {
    const out = sanitizeSVG('<img src=x onerror="alert(1)">')
    expect(out.svgContent).toBe('')
  })
})
