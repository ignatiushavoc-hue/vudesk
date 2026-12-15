import { createClient } from '@supabase/supabase-js'

const projectUrl = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const expectedHost = 'hlynmdrdvwtybeuhkpvb.supabase.co'

if (!projectUrl || !publishableKey) {
  throw new Error('Missing staging Supabase URL or publishable key.')
}
const parsedUrl = new URL(projectUrl)
if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== expectedHost) {
  throw new Error(`Refusing to test a non-staging Supabase project: ${parsedUrl.hostname}`)
}

function required(name) {
  const value = process.env[name]
  if (!value) throw new Error(`Missing GitHub staging environment secret: ${name}`)
  return value
}

async function signIn(label, emailName, passwordName) {
  const client = createClient(projectUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await client.auth.signInWithPassword({
    email: required(emailName),
    password: required(passwordName),
  })
  if (error || !data.user) throw new Error(`${label} staging sign-in failed: ${error?.message ?? 'no user returned'}`)
  const { data: verified, error: verifyError } = await client.auth.getUser()
  if (verifyError || !verified.user || verified.user.id !== data.user.id) {
    throw new Error(`${label} staging session verification failed.`)
  }
  console.log(`PASS ${label}: authenticated staging identity verified.`)
  return { client, user: data.user }
}

async function assertHiddenProfileIsPrivate(owner, viewer, label) {
  const { data: original, error: readError } = await owner.client
    .from('profiles')
    .select('profile_visibility')
    .eq('id', owner.user.id)
    .single()
  if (readError || !original) throw new Error(`${label}: owner cannot read their own profile: ${readError?.message ?? 'missing profile'}`)

  let changed = false
  let failure
  try {
    const { data: updated, error: updateError } = await owner.client
      .from('profiles')
      .update({ profile_visibility: 'hidden' })
      .eq('id', owner.user.id)
      .select('id')
      .single()
    if (updateError || !updated) throw new Error(`${label}: could not temporarily hide own profile: ${updateError?.message ?? 'no row updated'}`)
    changed = true

    const { data: ownHidden, error: ownHiddenError } = await owner.client
      .from('profiles')
      .select('id')
      .eq('id', owner.user.id)
      .maybeSingle()
    if (ownHiddenError || !ownHidden) throw new Error(`${label}: owner lost access to their hidden profile.`)

    const { data: peerView, error: peerError } = await viewer.client
      .from('profiles')
      .select('id')
      .eq('id', owner.user.id)
      .maybeSingle()
    if (peerError) throw new Error(`${label}: peer profile query errored: ${peerError.message}`)
    if (peerView) throw new Error(`${label}: another authenticated user can read a hidden profile.`)

    console.log(`PASS ${label}: owner retains access; unrelated user cannot read hidden profile.`)
  } catch (error) {
    failure = error
  } finally {
    if (changed) {
      const { error: restoreError } = await owner.client
        .from('profiles')
        .update({ profile_visibility: original.profile_visibility })
        .eq('id', owner.user.id)
      if (restoreError) {
        throw new Error(`${label}: FAILED TO RESTORE profile visibility. Manually restore it in staging. ${restoreError.message}`)
      }
    }
  }
  if (failure) throw failure
}

const [userA, userB] = await Promise.all([
  signIn('User A', 'STAGING_USER_A_EMAIL', 'STAGING_USER_A_PASSWORD'),
  signIn('User B', 'STAGING_USER_B_EMAIL', 'STAGING_USER_B_PASSWORD'),
])

if (userA.user.id === userB.user.id) {
  throw new Error('The two staging test identities must be different accounts.')
}

await assertHiddenProfileIsPrivate(userA, userB, 'User A profile isolation')
await assertHiddenProfileIsPrivate(userB, userA, 'User B profile isolation')

await Promise.all([
  userA.client.auth.signOut(),
  userB.client.auth.signOut(),
])
console.log('Authenticated staging identity and profile RLS checks passed.')
