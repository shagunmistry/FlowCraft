import { describe, expect, it } from 'vitest'
import {
  activateSubscription,
  applySubscriptionChange,
  grantsAccess,
  ownsCheckoutSession,
  isFlowcraftCheckout,
} from '@/lib/subscription-sync'
import { fakeDb } from './fake-db'

const user = { id: 'u1', email: 'a@x.io' }

describe('ownsCheckoutSession', () => {
  it('accepts the user the session was created for', () => {
    expect(ownsCheckoutSession({ client_reference_id: 'u1', customer_email: 'other@x.io' }, user)).toBe(true)
  })
  it('rejects another user even if the email matches', () => {
    expect(ownsCheckoutSession({ client_reference_id: 'u2', customer_email: 'a@x.io' }, user)).toBe(false)
  })
  it('falls back to email for sessions without a user id', () => {
    expect(ownsCheckoutSession({ client_reference_id: null, customer_email: 'A@X.io' }, user)).toBe(true)
    expect(ownsCheckoutSession({ client_reference_id: null, customer_email: 'b@x.io' }, user)).toBe(false)
    expect(ownsCheckoutSession({ client_reference_id: null, customer_email: null }, { id: 'u1' })).toBe(false)
  })
})

describe('grantsAccess', () => {
  it('only grants for active or trialing subscriptions', () => {
    expect(['active', 'trialing', 'canceled', 'past_due', 'incomplete'].filter(grantsAccess)).toEqual(['active', 'trialing'])
  })
})

describe('activateSubscription', () => {
  it('marks the matching user row subscribed', async () => {
    const db = fakeDb({ users: [{ user_id: 'u1', email: 'a@x.io', subscribed: false }] })
    await expect(activateSubscription(db.client, { userId: 'u1', email: 'a@x.io', subscriptionId: 'sub_1' })).resolves.toBe('u1')
    expect(db.tables.users[0]).toMatchObject({ subscribed: true, plan: 'sub_1', date_cancelled: null })
  })
  it('creates the row when a known user has none', async () => {
    const db = fakeDb({ users: [] })
    await activateSubscription(db.client, { userId: 'u1', email: 'a@x.io', subscriptionId: 'sub_1' })
    expect(db.tables.users).toEqual([expect.objectContaining({ user_id: 'u1', subscribed: true, plan: 'sub_1' })])
  })
  it('matches by email when there is no user id', async () => {
    const db = fakeDb({ users: [{ user_id: 'u9', email: 'a@x.io', subscribed: false }] })
    await expect(activateSubscription(db.client, { email: 'a@x.io', subscriptionId: 'sub_1' })).resolves.toBe('u9')
  })
  it('returns null when nothing matches an email-only checkout', async () => {
    const db = fakeDb({ users: [] })
    await expect(activateSubscription(db.client, { email: 'a@x.io', subscriptionId: 'sub_1' })).resolves.toBeNull()
    expect(db.tables.users).toEqual([])
  })
  it('throws on a database error so Stripe retries', async () => {
    const db = fakeDb({ users: [] }, ['update:users'])
    await expect(activateSubscription(db.client, { userId: 'u1', subscriptionId: 'sub_1' })).rejects.toThrow(/failed/)
  })
})

describe('applySubscriptionChange', () => {
  const sub = (over = {}) => ({ id: 'sub_1', status: 'active', cancel_at_period_end: false, current_period_end: 1800000000, metadata: { app: 'flowcraft' }, ...over })
  const rows = () => ({ users: [{ user_id: 'u1', plan: 'sub_1', subscribed: true }] as any[] })

  it('records a scheduled cancellation', async () => {
    const db = fakeDb(rows())
    await applySubscriptionChange(db.client, sub({ cancel_at_period_end: true }))
    expect(db.tables.users[0]).toMatchObject({ subscribed: true, date_cancelled: new Date(1800000000 * 1000).toISOString() })
  })
  it('revokes access when deleted', async () => {
    const db = fakeDb(rows())
    await applySubscriptionChange(db.client, sub({ status: 'canceled' }), { deleted: true })
    expect(db.tables.users[0].subscribed).toBe(false)
  })
  it('throws when an active FlowCraft subscription matches no row', async () => {
    const db = fakeDb({ users: [] })
    await expect(applySubscriptionChange(db.client, sub())).rejects.toThrow(/sub_1/)
  })
  it('ignores unmatched subscriptions that are not FlowCraft ones', async () => {
    const db = fakeDb({ users: [] })
    await expect(applySubscriptionChange(db.client, sub({ metadata: {} }))).resolves.toBe(0)
  })
})

describe('isFlowcraftCheckout', () => {
  it('accepts a session this app created', () => {
    expect(isFlowcraftCheckout({ metadata: { app: 'flowcraft' } })).toBe(true)
  })

  it('rejects other products billed on the same Stripe account', () => {
    expect(isFlowcraftCheckout({ metadata: {} })).toBe(false)
    expect(isFlowcraftCheckout({ metadata: null })).toBe(false)
  })
})
