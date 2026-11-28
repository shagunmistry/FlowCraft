import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-auth/server'
import { createAdminClient } from '@/lib/supabase-admin'
import { isBlogAdmin } from '@/lib/blog-admin'

const FIELDS = ['title', 'summary', 'image_url', 'content'] as const

export async function POST(req: Request) {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!isBlogAdmin(data?.user?.id, process.env.BLOG_ADMIN_ID)) {
    return NextResponse.json({ error: 'Not allowed' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  if (!FIELDS.every((f) => typeof body?.[f] === 'string' && body[f].trim())) {
    return NextResponse.json({ error: 'Please fill in all fields' }, { status: 400 })
  }

  const now = new Date().toISOString()
  const { error } = await createAdminClient().from('blog_posts').insert([
    {
      title: body.title,
      description: body.summary,
      image_url: body.image_url,
      content: body.content,
      created_at: now,
      published_at: now,
    },
  ])
  if (error) {
    console.error('Error inserting blog post', error)
    return NextResponse.json({ error: 'Could not create the blog post' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
