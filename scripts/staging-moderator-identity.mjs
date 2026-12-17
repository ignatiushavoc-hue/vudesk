import { createClient } from '@supabase/supabase-js'

const projectUrl = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const expectedHost = 'hlynmdrdvwtybeuhkpvb.supabase.co'

if (!projectUrl || !publishableKey) throw new Error('Missing staging Supabase configuration.')
const parsedUrl = new URL(projectUrl)
if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== expectedHost) {
  throw new Error(`Refusing to test a non-staging Supabase project: ${parsedUrl.hostname}`)
}

const email = process.env.STAGING_MODERATOR_EMAIL
const password = process.env.STAGING_MODERATOR_PASSWORD
if (!email || !password) throw new Error('Missing staging moderator test identity secrets.')

const client = createClient(projectUrl, publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const { data, error } = await client.auth.signInWithPassword({ email, password })
if (error || !data.user) throw new Error(`Moderator test identity sign-in failed: ${error?.message ?? 'no user returned'}`)

const { data: verified, error: verifyError } = await client.auth.getUser()
if (verifyError || !verified.user || verified.user.id !== data.user.id) {
  throw new Error('Moderator test identity session verification failed.')
}

const { data: isModerator, error: moderatorError } = await client.rpc('is_vudesk_moderator')
if (moderatorError) throw new Error(`Could not verify moderator allowlist status: ${moderatorError.message}`)
if (isModerator !== false) {
  throw new Error('The new test identity already has moderator privileges; stop and inspect staging before proceeding.')
}

console.log('PASS: third staging identity authenticated successfully.')
console.log('PASS: third staging identity currently has NO moderator privileges.')
console.log(`STAGING_MODERATOR_TEST_USER_ID=${data.user.id}`)
await client.auth.signOut()
