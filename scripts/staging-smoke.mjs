import { createClient } from '@supabase/supabase-js'

const projectUrl = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const expectedHost = 'hlynmdrdvwtybeuhkpvb.supabase.co'

if (!projectUrl || !publishableKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY staging secrets.')
}

const parsedUrl = new URL(projectUrl)
if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== expectedHost) {
  throw new Error(`Refusing to test a non-staging Supabase project: ${parsedUrl.hostname}`)
}

const supabase = createClient(projectUrl, publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function checkPublicQuery(label, query) {
  const { data, error } = await query
  if (error) throw new Error(`${label} failed: ${error.message}`)
  if (!Array.isArray(data)) throw new Error(`${label} returned an unexpected response.`)
  console.log(`PASS ${label}: Supabase returned ${data.length} row(s).`)
}

await checkPublicQuery(
  'Anonymous public job discovery',
  supabase.from('jobs')
    .select('id,title,status')
    .eq('status', 'open')
    .limit(5),
)

await checkPublicQuery(
  'Anonymous public creator profiles',
  supabase.from('profiles')
    .select('id,display_name,imvu_username')
    .eq('profile_visibility', 'public')
    .limit(5),
)

console.log('Staging read-only integration checks passed. No records were created, changed, or deleted.')
