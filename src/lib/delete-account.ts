import type { SupabaseClient } from '@supabase/supabase-js'
import type Stripe from 'stripe'

const ENDED = ['canceled', 'incomplete_expired']

/** Stops billing before anything is removed, so nobody pays for a deleted account. */
async function cancelBilling(stripe: Stripe, subscriptionId: string) {
  try {
    const subscription = await stripe.subscriptions.retrieve(subscriptionId)
    if (!ENDED.includes(subscription.status)) {
      await stripe.subscriptions.cancel(subscriptionId)
    }
  } catch (error: any) {
    if (error?.code !== 'resource_missing') throw error
  }
}

/**
 * Permanently removes one user's data and login. `userId` must come from the
 * authenticated session, never from the request.
 */
export async function deleteAccount(
  db: SupabaseClient,
  stripe: Stripe,
  userId: string,
) {
  if (!userId) throw new Error('Missing user id')

  const { data, error } = await db
    .from('users')
    .select('plan')
    .eq('user_id', userId)
  if (error) throw new Error(`Could not load account: ${error.message}`)

  for (const row of data ?? []) {
    if (row.plan?.startsWith('sub_')) await cancelBilling(stripe, row.plan)
  }

  // `users` goes last among the tables so a retry can still find the plan.
  for (const table of [
    'diagram_chat_messages',
    'diagram_likes',
    'diagram_saves',
    'shareable_links',
    'api_keys',
    'diagrams',
    'users',
  ]) {
    const { error: deleteError } = await db
      .from(table)
      .delete()
      .eq('user_id', userId)
    if (deleteError) {
      throw new Error(`Could not delete ${table}: ${deleteError.message}`)
    }
  }

  const { error: authError } = await db.auth.admin.deleteUser(userId)
  if (authError) throw new Error(`Could not delete login: ${authError.message}`)
}
