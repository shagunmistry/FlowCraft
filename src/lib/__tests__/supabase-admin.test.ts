import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAdminClient } from '@/lib/supabase-admin'

afterEach(() => vi.unstubAllEnvs())

describe('createAdminClient', () => {
  it('refuses to run without the service role key', () => {
    vi.stubEnv('SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    expect(() => createAdminClient()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/)
  })

  it('refuses the public key in place of the service role key', () => {
    vi.stubEnv('SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('SUPABASE_PRIVATE_KEY', 'public-key')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'public-key')
    expect(() => createAdminClient()).toThrow(/public key/)
  })

  it('creates a client when configured', () => {
    vi.stubEnv('SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('SUPABASE_PRIVATE_KEY', 'public-key')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
    expect(createAdminClient().from).toBeTypeOf('function')
  })
})
