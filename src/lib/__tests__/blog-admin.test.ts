import { describe, expect, it } from 'vitest'
import { isBlogAdmin } from '@/lib/blog-admin'

describe('isBlogAdmin', () => {
  it('matches only the configured admin', () => {
    expect(isBlogAdmin('u1', 'u1')).toBe(true)
    expect(isBlogAdmin('u2', 'u1')).toBe(false)
  })
  it('denies everyone when no admin is configured', () => {
    expect(isBlogAdmin(undefined, undefined)).toBe(false)
    expect(isBlogAdmin('u1', '')).toBe(false)
  })
})
