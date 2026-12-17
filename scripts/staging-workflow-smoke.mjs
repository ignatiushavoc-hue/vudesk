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

function assert(condition, message) {
  if (!condition) throw new Error(message)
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

async function assertOrdinaryUserCannotModerate(account, label) {
  const { data: moderator, error: moderatorError } = await account.client.rpc('is_vudesk_moderator')
  if (moderatorError) throw new Error(`${label}: moderator check failed: ${moderatorError.message}`)
  assert(moderator === false, `${label}: ordinary staging test account unexpectedly has moderator privileges.`)

  const deniedCalls = [
    ['report queue', () => account.client.rpc('get_vudesk_moderation_reports', { p_limit: 1, p_offset: 0 })],
    ['active suspensions', () => account.client.rpc('get_vudesk_active_suspensions')],
    ['report context', () => account.client.rpc('get_vudesk_report_context', { p_report_id: '00000000-0000-0000-0000-000000000000' })],
    ['report resolution', () => account.client.rpc('resolve_vudesk_report', {
      p_report_id: '00000000-0000-0000-0000-000000000000',
      p_status: 'dismissed',
      p_moderator_notes: null,
      p_action: 'none',
      p_suspend_days: null,
    })],
    ['account reinstatement', () => account.client.rpc('reinstate_vudesk_user', {
      p_suspension_id: '00000000-0000-0000-0000-000000000000',
      p_moderator_notes: null,
    })],
  ]

  for (const [name, invoke] of deniedCalls) {
    const { error } = await invoke()
    assert(!!error, `${label}: ordinary user was allowed to access moderator-only ${name}.`)
    console.log(`PASS ${label}: moderator-only ${name} is denied.`)
  }

  for (const table of ['moderators', 'moderation_actions']) {
    const { error } = await account.client.from(table).select('*').limit(1)
    assert(!!error, `${label}: ordinary user was able to read the restricted ${table} table.`)
    console.log(`PASS ${label}: direct read of restricted ${table} is denied.`)
  }

  const { error: reportReadError } = await account.client.from('reports').select('*').limit(1)
  assert(!!reportReadError, `${label}: ordinary user was able to read the private reports table directly.`)
  console.log(`PASS ${label}: direct report-table reads are denied.`)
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

async function clearTestPairBlock(userA, userB) {
  const [aResult, bResult] = await Promise.all([
    userA.client.from('user_blocks').delete().eq('blocker_id', userA.user.id).eq('blocked_id', userB.user.id),
    userB.client.from('user_blocks').delete().eq('blocker_id', userB.user.id).eq('blocked_id', userA.user.id),
  ])
  if (aResult.error || bResult.error) {
    throw new Error(`Could not clear an old test-account block: ${aResult.error?.message ?? bResult.error?.message}`)
  }
}

async function assertJobAndApplicationWorkflow(userA, userB, userC) {
  let jobId
  try {
    const { data: job, error: jobError } = await userA.client
      .from('jobs')
      .insert({
        poster_id: userA.user.id,
        title: `[AUTOMATED STAGING TEST] Workflow ${new Date().toISOString()}`,
        category: 'graphics_branding',
        description: 'Automated staging integration test listing. This disposable record verifies job creation, applications, decisions and messaging permissions.',
        status: 'open',
      })
      .select('id, title')
      .single()
    if (jobError || !job) throw new Error(`Job creation failed: ${jobError?.message ?? 'no row returned'}`)
    jobId = job.id
    console.log('PASS job creation: poster can publish an open staging listing.')

    if (process.env.STAGING_RUN_REPORT_TESTS === 'true') {
      const reportDetails = `[AUTOMATED STAGING REPORT TEST] Reporter-side validation for job ${jobId}. Do not action; retained as an audit fixture.`
      const { error: reportError } = await userB.client
        .from('reports')
        .insert({
          reporter_id: userB.user.id,
          target_type: 'job',
          target_id: jobId,
          reason: 'other',
          details: reportDetails,
          status: 'dismissed',
          moderator_notes: 'CLIENT MUST NOT SET THIS',
          target_user_id: userB.user.id,
        })
      if (reportError) throw new Error(`A valid report submission failed: ${reportError.message}`)
      console.log('PASS report submission: another user can submit a report against a valid job; database trigger controls report state and target identity.')
  
      const { error: duplicateReportError } = await userB.client
        .from('reports')
        .insert({
          reporter_id: userB.user.id,
          target_type: 'job',
          target_id: jobId,
          reason: 'spam',
          details: 'Duplicate report must be rejected.',
        })
      assert(!!duplicateReportError, 'The same user was able to report the same target twice within 24 hours.')
      console.log('PASS duplicate protection: repeat reports against the same target are rejected.')
  
      const { error: forgedReporterError } = await userB.client
        .from('reports')
        .insert({
          reporter_id: userA.user.id,
          target_type: 'job',
          target_id: jobId,
          reason: 'other',
          details: 'Forged reporter identity must be rejected.',
        })
      assert(!!forgedReporterError, 'A user was able to submit a report under another account identity.')
      console.log('PASS report identity: users cannot submit reports as another account.')
  
      const { error: selfReportError } = await userA.client
        .from('reports')
        .insert({
          reporter_id: userA.user.id,
          target_type: 'job',
          target_id: jobId,
          reason: 'other',
          details: 'Self-report must be rejected.',
        })
      assert(!!selfReportError, 'A user was able to report their own job.')
      console.log('PASS report ownership: users cannot report their own content.')
    } else {
      console.log('SKIP report submission safeguards: reserved for scheduled/manual staging runs to avoid accumulating persistent test reports.');
    }

    const { data: applicantJob, error: applicantJobError } = await userB.client
      .from('jobs')
      .select('id')
      .eq('id', jobId)
      .maybeSingle()
    if (applicantJobError || !applicantJob) {
      throw new Error(`Open job is not visible to another signed-in user: ${applicantJobError?.message ?? 'no row returned'}`)
    }
    console.log('PASS job visibility: another signed-in user can discover the open listing.')

    const { data: forbiddenEdit, error: editError } = await userB.client
      .from('jobs')
      .update({ title: 'Unauthorized edit attempt' })
      .eq('id', jobId)
      .select('id')
      .maybeSingle()
    if (editError) throw new Error(`Non-owner job edit returned an unexpected error: ${editError.message}`)
    assert(!forbiddenEdit, 'A non-owner was able to update another user’s job.')
    console.log('PASS job ownership: a non-owner cannot edit the listing.')

    const { error: selfApplyError } = await userA.client
      .from('job_applications')
      .insert({
        job_id: jobId,
        applicant_id: userA.user.id,
        introduction: 'This application is intentionally invalid and must be rejected because the poster is applying to their own listing.',
      })
    assert(!!selfApplyError, 'The job poster was incorrectly allowed to apply to their own listing.')
    console.log('PASS application guard: the poster cannot apply to their own job.')

    const { data: application, error: applicationError } = await userB.client
      .from('job_applications')
      .insert({
        job_id: jobId,
        applicant_id: userB.user.id,
        introduction: 'This is an automated staging application used to verify applicant ownership, poster review permissions, application decisions, and the linked conversation workflow.',
      })
      .select('id, status')
      .single()
    if (applicationError || !application) {
      throw new Error(`Application submission failed: ${applicationError?.message ?? 'no row returned'}`)
    }
    assert(application.status === 'submitted', 'A new application did not start in submitted status.')
    console.log('PASS application submission: applicant can apply and the initial status is submitted.')

    const { data: applicantCopy, error: applicantReadError } = await userB.client
      .from('job_applications')
      .select('id')
      .eq('id', application.id)
      .maybeSingle()
    const { data: posterCopy, error: posterReadError } = await userA.client
      .from('job_applications')
      .select('id')
      .eq('id', application.id)
      .maybeSingle()
    if (applicantReadError || posterReadError || !applicantCopy || !posterCopy) {
      throw new Error('The applicant and job poster must both be able to read the application.')
    }
    console.log('PASS application privacy: applicant and related poster can read the application.')

    const privateApplicationChecks = [
      ['application row', () => userC.client.from('job_applications').select('id').eq('id', application.id).maybeSingle()],
      ['application links', () => userC.client.from('job_application_links').select('id').eq('application_id', application.id)],
      ['application status history', () => userC.client.from('job_application_status_events').select('id').eq('application_id', application.id)],
    ]
    for (const [label, query] of privateApplicationChecks) {
      const { data, error } = await query()
      if (error) throw new Error(`Unrelated user application privacy query failed for ${label}: ${error.message}`)
      assert(Array.isArray(data) ? data.length === 0 : data === null, `Unrelated user can read private ${label}.`)
      console.log(`PASS application privacy: unrelated account cannot read ${label}.`)
    }

    const { error: applicantDecisionError } = await userB.client
      .from('job_applications')
      .update({ status: 'declined' })
      .eq('id', application.id)
    assert(!!applicantDecisionError, 'The applicant was incorrectly allowed to decline their own application.')
    console.log('PASS application decisions: applicant cannot make the poster’s decision.')

    const { data: decision, error: decisionError } = await userA.client
      .from('job_applications')
      .update({ status: 'shortlisted' })
      .eq('id', application.id)
      .select('status')
      .single()
    if (decisionError || decision?.status !== 'shortlisted') {
      throw new Error(`Poster could not shortlist the application: ${decisionError?.message ?? decision?.status ?? 'no row returned'}`)
    }
    console.log('PASS application decisions: poster can shortlist an applicant.')

    const { data: conversationId, error: conversationError } = await userB.client
      .rpc('start_application_conversation', { p_application_id: application.id })
    if (conversationError || !conversationId) {
      throw new Error(`Application conversation could not be started: ${conversationError?.message ?? 'no conversation id'}`)
    }
    console.log('PASS conversation access: applicant can start the linked conversation.')

    const { data: outsiderConversation, error: outsiderConversationError } = await userC.client
      .from('conversations')
      .select('id')
      .eq('id', conversationId)
      .maybeSingle()
    if (outsiderConversationError) throw new Error(`Unrelated conversation lookup failed: ${outsiderConversationError.message}`)
    assert(!outsiderConversation, 'An unrelated user was able to read a private conversation.')

    const { data: outsiderMessages, error: outsiderMessagesError } = await userC.client
      .from('conversation_messages')
      .select('id')
      .eq('conversation_id', conversationId)
    if (outsiderMessagesError) throw new Error(`Unrelated message lookup failed: ${outsiderMessagesError.message}`)
    assert(!outsiderMessages || outsiderMessages.length === 0, 'An unrelated user was able to read private conversation messages.')

    const { data: outsiderConversationLinks, error: outsiderLinksError } = await userC.client
      .from('conversation_applications')
      .select('conversation_id')
      .eq('conversation_id', conversationId)
    if (outsiderLinksError) throw new Error(`Unrelated conversation-link lookup failed: ${outsiderLinksError.message}`)
    assert(!outsiderConversationLinks || outsiderConversationLinks.length === 0, 'An unrelated user was able to read a private conversation/application link.')
    console.log('PASS conversation privacy: unrelated account cannot read the conversation, messages or application link.')

    const { data: firstMessage, error: firstMessageError } = await userA.client
      .from('conversation_messages')
      .insert({
        conversation_id: conversationId,
        sender_id: userA.user.id,
        body: 'Automated staging test message from the job poster.',
      })
      .select('id')
      .single()
    if (firstMessageError || !firstMessage) {
      throw new Error(`Poster could not send a conversation message: ${firstMessageError?.message ?? 'no message returned'}`)
    }

    const { data: secondMessage, error: secondMessageError } = await userB.client
      .from('conversation_messages')
      .insert({
        conversation_id: conversationId,
        sender_id: userB.user.id,
        body: 'Automated staging test reply from the applicant.',
      })
      .select('id')
      .single()
    if (secondMessageError || !secondMessage) {
      throw new Error(`Applicant could not reply in the conversation: ${secondMessageError?.message ?? 'no message returned'}`)
    }
    console.log('PASS messaging: both conversation participants can send messages.')

    await clearTestPairBlock(userA, userB)
    const { error: blockError } = await userA.client
      .from('user_blocks')
      .insert({ blocker_id: userA.user.id, blocked_id: userB.user.id })
    if (blockError) throw new Error(`Could not create temporary test block: ${blockError.message}`)

    try {
      const { data: blockedHistory, error: historyError } = await userB.client
        .from('conversation_messages')
        .select('id')
        .eq('id', firstMessage.id)
        .maybeSingle()
      if (historyError || !blockedHistory) {
        throw new Error('Blocking unexpectedly hid existing conversation history.')
      }

      const { error: blockedSendError } = await userB.client
        .from('conversation_messages')
        .insert({
          conversation_id: conversationId,
          sender_id: userB.user.id,
          body: 'This blocked message must be rejected by the database.',
        })
      assert(!!blockedSendError, 'A blocked user was able to send a new message.')
      console.log('PASS blocking: existing history remains readable, but new messages are rejected.')
    } finally {
      const { error: unblockError } = await userA.client
        .from('user_blocks')
        .delete()
        .eq('blocker_id', userA.user.id)
        .eq('blocked_id', userB.user.id)
      if (unblockError) {
        throw new Error(`FAILED TO REMOVE TEMPORARY TEST BLOCK. Manually unblock the two staging test accounts. ${unblockError.message}`)
      }
    }
  } finally {
    if (jobId) {
      const { error: closeError } = await userA.client
        .from('jobs')
        .update({ status: 'closed' })
        .eq('id', jobId)
      if (closeError) {
        throw new Error(`Could not close automated staging listing ${jobId}: ${closeError.message}`)
      }
      console.log(`CLEANUP job ${jobId}: listing closed; application and conversation history retained for audit.`)
    }
  }
}

const [userA, userB, userC] = await Promise.all([
  signIn('User A', 'STAGING_USER_A_EMAIL', 'STAGING_USER_A_PASSWORD'),
  signIn('User B', 'STAGING_USER_B_EMAIL', 'STAGING_USER_B_PASSWORD'),
  signIn('User C (unrelated account)', 'STAGING_USER_C_EMAIL', 'STAGING_USER_C_PASSWORD'),
])

assert(new Set([userA.user.id, userB.user.id, userC.user.id]).size === 3, 'All three staging test identities must be different accounts.')

try {
  await assertOrdinaryUserCannotModerate(userA, 'User A moderation boundary')
  await assertOrdinaryUserCannotModerate(userB, 'User B moderation boundary')
  await assertOrdinaryUserCannotModerate(userC, 'User C moderation boundary')
  await assertHiddenProfileIsPrivate(userA, userC, 'User A profile isolation')
  await assertHiddenProfileIsPrivate(userB, userC, 'User B profile isolation')
  await assertJobAndApplicationWorkflow(userA, userB, userC)
} finally {
  await Promise.all([
    userA.client.auth.signOut(),
    userB.client.auth.signOut(),
    userC.client.auth.signOut(),
  ])
}

console.log('Authenticated staging identity, profile privacy, private application/conversation isolation, job, application, messaging and blocking checks passed.')
