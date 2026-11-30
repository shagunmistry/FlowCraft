import { describe, expect, it } from 'vitest'
import { isInHeaderZone } from '@/lib/viewer-header'

describe('isInHeaderZone', () => {
  it('covers the header when the viewer starts at the top of the window', () => {
    expect(isInHeaderZone(40, 0)).toBe(true)
    expect(isInHeaderZone(200, 0)).toBe(false)
  })

  it('moves down with a viewer that sits under the site navbar', () => {
    // Viewer top 64px, navbar ends at 77px: the header is reached at about 99px.
    expect(isInHeaderZone(99, 64)).toBe(true)
    expect(isInHeaderZone(144, 64)).toBe(false)
  })

  it('follows a viewer scrolled partly out of view', () => {
    expect(isInHeaderZone(100, -40)).toBe(false)
  })
})
