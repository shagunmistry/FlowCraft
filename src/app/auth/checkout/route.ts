import { createClient } from '@/lib/supabase-auth/server'
import { redirect } from 'next/navigation'
import { NextRequest } from 'next/server'
import Stripe from 'stripe'
import { createAdminClient } from '@/lib/supabase-admin'
import {
  activateSubscription,
  grantsAccess,
  isFlowcraftCheckout,
  ownsCheckoutSession,
} from '@/lib/subscription-sync'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const checkoutSessionId = searchParams.get('session_id')

  if (!checkoutSessionId || !process.env.STRIPE_SECRET_KEY) {
    return redirect('/dashboard')
  }

  const _stripe = new Stripe(process.env.STRIPE_SECRET_KEY)
  const supabase = await createClient()

  const { data, error } = await supabase.auth.getUser()

  if (error || !data?.user) {
    return redirect('/login')
  }

  const session = await _stripe.checkout.sessions.retrieve(checkoutSessionId)

  if (
    !session ||
    session.payment_status !== 'paid' ||
    session.mode !== 'subscription' ||
    !isFlowcraftCheckout(session)
  ) {
    return redirect('/dashboard')
  }

  const subscriptionId = session.subscription as string
  if (!ownsCheckoutSession(session, data.user)) {
    console.warn(`Checkout ${session.id} does not belong to this user`)
    return redirect('/dashboard')
  }

  // An old session id must not bring back a subscription that has ended.
  const subscription = await _stripe.subscriptions.retrieve(subscriptionId)
  if (!grantsAccess(subscription.status)) {
    return redirect('/dashboard')
  }

  try {
    await activateSubscription(createAdminClient(), {
      userId: data.user.id,
      email: data.user.email,
      subscriptionId,
    })
  } catch (activationError) {
    console.error('Error activating subscription', activationError)
    return redirect(
      '/error?message=Error updating user subscription status! Please contact support.',
    )
  }

  return redirect('/dashboard')
}
