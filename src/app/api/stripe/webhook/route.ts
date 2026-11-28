import { NextRequest } from 'next/server'
import Stripe from 'stripe'
import { trackServer } from '@/lib/analytics-server'
import { createAdminClient } from '@/lib/supabase-admin'
import {
  activateSubscription,
  applySubscriptionChange,
  isFlowcraftCheckout,
} from '@/lib/subscription-sync'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!

export async function POST(request: NextRequest) {
  const body = await request.text()
  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    return new Response(JSON.stringify({ error: 'Missing signature' }), {
      status: 400,
    })
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
  } catch (err: any) {
    console.error('Webhook signature verification failed:', err.message)
    return new Response(JSON.stringify({ error: 'Invalid signature' }), {
      status: 400,
    })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session

        if (
          session.mode === 'subscription' &&
          isFlowcraftCheckout(session) &&
          session.payment_status !== 'unpaid' &&
          session.subscription
        ) {
          // Backup handler: update user if the redirect didn't catch it
          const userId = await activateSubscription(createAdminClient(), {
            userId: session.client_reference_id,
            email: session.customer_email ?? session.customer_details?.email,
            subscriptionId: session.subscription as string,
          })

          if (userId) {
            // Most reliable conversion signal: the browser may never return
            // from Stripe. Keyed by Supabase user id, no email or amount.
            await trackServer('subscription_started', userId)
          } else {
            console.warn(`Webhook: no account for checkout ${session.id}`)
          }
        }
        break
      }

      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        await applySubscriptionChange(
          createAdminClient(),
          event.data.object as Stripe.Subscription,
          { deleted: event.type === 'customer.subscription.deleted' },
        )
        break
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice
        const subscriptionId =
          typeof invoice.subscription === 'string'
            ? invoice.subscription
            : invoice.subscription?.id

        if (subscriptionId) {
          console.warn(
            `Webhook: Payment failed for subscription ${subscriptionId}`,
          )
          // Don't immediately unsubscribe — Stripe will retry.
          // The subscription.deleted event handles final cancellation.
        }
        break
      }

      default:
        // Unhandled event type — ignore
        break
    }
  } catch (err: any) {
    console.error(`Webhook handler error for ${event.type}:`, err.message)
    return new Response(JSON.stringify({ error: 'Webhook handler failed' }), {
      status: 500,
    })
  }

  return new Response(JSON.stringify({ received: true }), { status: 200 })
}
