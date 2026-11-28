import { describe, expect, it, vi } from 'vitest'
import { deleteAccount } from '@/lib/delete-account'
import { fakeDb } from './fake-db'

const seed = (plan = '') => ({
  users: [{ user_id: 'u1', plan }, { user_id: 'u2', plan: '' }],
  diagrams: [{ user_id: 'u1' }, { user_id: 'u2' }],
  shareable_links: [{ user_id: 'u1' }],
})
const stripeWith = (status: string) => ({
  subscriptions: {
    retrieve: vi.fn(async () => ({ status })),
    cancel: vi.fn(async () => ({})),
  },
})

describe('deleteAccount', () => {
  it("removes only that user's data and the login", async () => {
    const db = fakeDb(seed())
    await deleteAccount(db.client, stripeWith('active') as any, 'u1')
    expect(db.tables.users).toEqual([{ user_id: 'u2', plan: '' }])
    expect(db.tables.diagrams).toEqual([{ user_id: 'u2' }])
    expect(db.tables.shareable_links).toEqual([])
    expect(db.log.at(-1)).toBe('auth.delete:u1')
  })
  it('cancels a live subscription first', async () => {
    const stripe = stripeWith('active')
    await deleteAccount(fakeDb(seed('sub_1')).client, stripe as any, 'u1')
    expect(stripe.subscriptions.cancel).toHaveBeenCalledWith('sub_1')
  })
  it('deletes nothing if the subscription cannot be cancelled', async () => {
    const db = fakeDb(seed('sub_1'))
    const stripe = stripeWith('active')
    stripe.subscriptions.cancel.mockRejectedValue(new Error('stripe down'))
    await expect(deleteAccount(db.client, stripe as any, 'u1')).rejects.toThrow('stripe down')
    expect(db.tables.users).toHaveLength(2)
    expect(db.tables.diagrams).toHaveLength(2)
  })
  it('continues when Stripe no longer knows the subscription', async () => {
    const db = fakeDb(seed('sub_gone'))
    const stripe = stripeWith('active')
    stripe.subscriptions.retrieve.mockRejectedValue(Object.assign(new Error('gone'), { code: 'resource_missing' }))
    await deleteAccount(db.client, stripe as any, 'u1')
    expect(db.tables.users).toHaveLength(1)
  })
  it('keeps the login when a data delete fails', async () => {
    const db = fakeDb(seed(), ['delete:diagrams'])
    await expect(deleteAccount(db.client, stripeWith('canceled') as any, 'u1')).rejects.toThrow(/failed/)
    expect(db.log).not.toContain('auth.delete:u1')
  })
})
