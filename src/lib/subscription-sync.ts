import type { SupabaseClient } from '@supabase/supabase-js'

type CheckoutSessionOwner = {
  client_reference_id: string | null
  customer_email: string | null
}

type SubscriptionState = {
  id: string
  status: string
  cancel_at_period_end: boolean
  current_period_end: number
  metadata?: Record<string, string> | null
}

export const grantsAccess = (status: string) =>
  status === 'active' || status === 'trialing'

/**
 * The Stripe account also sells other things, which must not unlock FlowCraft.
 * api/checkout-session sets this tag.
 */
export const isFlowcraftCheckout = (session: {
  metadata?: Record<string, string> | null
}) => session.metadata?.app === 'flowcraft'

/** A checkout session may only activate the account that started it. */
export function ownsCheckoutSession(
  session: CheckoutSessionOwner,
  user: { id: string; email?: string | null },
) {
  if (session.client_reference_id) {
    return session.client_reference_id === user.id
  }
  // Sessions created before we recorded the user id.
  const email = user.email?.toLowerCase()
  return !!email && session.customer_email?.toLowerCase() === email
}

/**
 * Marks a user subscribed. Returns the user id, or null when an email-only
 * checkout matches no account. Throws on database errors.
 */
export async function activateSubscription(
  db: SupabaseClient,
  {
    userId,
    email,
    subscriptionId,
  }: { userId?: string | null; email?: string | null; subscriptionId: string },
): Promise<string | null> {
  const values = {
    subscribed: true,
    plan: subscriptionId,
    date_subscribed: new Date().toISOString(),
    date_cancelled: null,
  }
  if (!userId && !email) return null

  const [column, match] = userId ? ['user_id', userId] : ['email', email!]
  const { data, error } = await db
    .from('users')
    .update(values)
    .eq(column, match)
    .select('user_id')
  if (error) throw new Error(`Could not activate subscription: ${error.message}`)
  if (data?.length) return data[0].user_id
  if (!userId) return null

  const { error: insertError } = await db
    .from('users')
    .insert([{ user_id: userId, email, ...values }])
  if (insertError) {
    throw new Error(`Could not create subscriber row: ${insertError.message}`)
  }
  return userId
}

/** Mirrors a Stripe subscription change. Returns the number of rows updated. */
export async function applySubscriptionChange(
  db: SupabaseClient,
  subscription: SubscriptionState,
  { deleted = false }: { deleted?: boolean } = {},
): Promise<number> {
  const values = deleted
    ? { subscribed: false, date_cancelled: new Date().toISOString() }
    : {
        subscribed: grantsAccess(subscription.status),
        date_cancelled: subscription.cancel_at_period_end
          ? new Date(subscription.current_period_end * 1000).toISOString()
          : null,
      }

  const { data, error } = await db
    .from('users')
    .update(values)
    .eq('plan', subscription.id)
    .select('user_id')
  if (error) throw new Error(`Could not update subscription: ${error.message}`)

  const count = data?.length ?? 0
  // The Stripe account also bills things that are not FlowCraft plans, so only
  // ours are required to match. Throwing makes Stripe retry, which covers an
  // update arriving before the checkout event.
  if (
    count === 0 &&
    !deleted &&
    grantsAccess(subscription.status) &&
    subscription.metadata?.app === 'flowcraft'
  ) {
    throw new Error(`No user row for active subscription ${subscription.id}`)
  }
  return count
}
