import { createClient } from '@/lib/supabase-auth/server'
import { NextRequest } from 'next/server'
import stripe from '@/lib/stripe'
import { createAdminClient } from '@/lib/supabase-admin'
import { deleteAccount } from '@/lib/delete-account'

export const dynamic = 'force-dynamic'

/**
 * GET endpoint to fetch user settings
 * Returns user profile information and preferences
 */
export async function GET() {
  try {
    const supabaseClient = await createClient()
    const { data: userData, error: authError } = await supabaseClient.auth.getUser()

    if (authError || !userData?.user) {
      return new Response(
        JSON.stringify({
          error: 'Unauthorized - User not authenticated',
        }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    // Fetch user information from the database
    const { data: userInfo, error: dbError } = await supabaseClient
      .from('users')
      .select('*')
      .eq('user_id', userData.user.id)
      .single()

    if (dbError) {
      return new Response(
        JSON.stringify({
          error: `Failed to fetch user settings: ${dbError.message}`,
        }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    console.log('Fetched user info:', userInfo)

    // Combine auth data with database user info
    const settings = {
      email: userData.user.email || userInfo?.email,
      user_id: userInfo?.user_id,
      display_name: userData.user.user_metadata?.display_name || null,
      subscription: {
        plan: userInfo?.subscribed ? 'pro' : 'free',
        subscribed: userInfo?.subscribed || false,
        date_subscribed: userInfo?.date_subscribed,
        date_cancelled: userInfo?.date_cancelled,
      },
      created_at: userInfo?.created_at,
    }

    return new Response(JSON.stringify({ settings }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error: any) {
    console.error('Error fetching settings:', error)
    return new Response(
      JSON.stringify({
        error: `Internal server error: ${error.message}`,
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      },
    )
  }
}

/**
 * PATCH endpoint to update user settings
 * Note: Based on current schema, most fields are managed by the system
 * This endpoint is reserved for future extensibility
 */
export async function PATCH(request: NextRequest) {
  try {
    const supabaseClient = await createClient()
    const { data: userData, error: authError } = await supabaseClient.auth.getUser()

    if (authError || !userData?.user) {
      return new Response(
        JSON.stringify({
          error: 'Unauthorized - User not authenticated',
        }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    const body = await request.json()
    const { display_name } = body

    if (typeof display_name !== 'string' || display_name.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: 'Invalid display name' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      )
    }

    if (display_name.trim().length > 50) {
      return new Response(
        JSON.stringify({ error: 'Display name must be 50 characters or less' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      )
    }

    const { error: updateError } = await supabaseClient.auth.updateUser({
      data: { display_name: display_name.trim() },
    })

    if (updateError) {
      return new Response(
        JSON.stringify({ error: `Failed to update: ${updateError.message}` }),
        { status: 500, headers: { 'Content-Type': 'application/json' } },
      )
    }

    return new Response(
      JSON.stringify({ message: 'Settings updated successfully' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  } catch (error: any) {
    console.error('Error updating settings:', error)
    return new Response(
      JSON.stringify({
        error: `Internal server error: ${error.message}`,
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      },
    )
  }
}

/**
 * DELETE endpoint to delete user account
 * This is a destructive operation that removes all user data
 */
export async function DELETE() {
  try {
    const supabaseClient = await createClient()
    const { data: userData, error: authError } = await supabaseClient.auth.getUser()

    if (authError || !userData?.user) {
      return new Response(
        JSON.stringify({
          error: 'Unauthorized - User not authenticated',
        }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    await deleteAccount(createAdminClient(), stripe, userData.user.id)
    await supabaseClient.auth.signOut({ scope: 'local' })

    return new Response(
      JSON.stringify({
        message: 'Account deleted successfully',
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )
  } catch (error: any) {
    console.error('Error deleting account:', error)
    return new Response(
      JSON.stringify({
        error: `Internal server error: ${error.message}`,
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      },
    )
  }
}
