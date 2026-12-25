import { createClient } from '@supabase/supabase-js'

const projectUrl = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const expectedHost = 'hlynmdrdvwtybeuhkpvb.supabase.co'

if (!projectUrl || !publishableKey) throw new Error('Missing staging Supabase configuration.')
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
function client() {
  return createClient(projectUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
async function signIn(label, emailName, passwordName) {
  const db = client()
  const { data, error } = await db.auth.signInWithPassword({
    email: required(emailName),
    password: required(passwordName),
  })
  if (error || !data.user) throw new Error(`${label} sign-in failed: ${error?.message ?? 'no user returned'}`)
  return { db, user: data.user }
}

const [moderator, target] = await Promise.all([
  signIn('Moderator', 'STAGING_MODERATOR_EMAIL', 'STAGING_MODERATOR_PASSWORD'),
  signIn('Target', 'STAGING_USER_A_EMAIL', 'STAGING_USER_A_PASSWORD'),
])
// Use the isolated moderator test identity as the moderation-fixture reporter.
// The ordinary-user workflow suite separately verifies report submission and
// its safeguards. This prevents repeated moderator test runs from exhausting
// the ordinary test user's five-reports-per-24-hours allowance.
const reporter = moderator

let testJobId
let reportIds = []
try {
  const { data: verified, error: verifyError } = await moderator.db.auth.getUser()
  assert(!verifyError && verified.user?.id === moderator.user.id, 'Moderator session verification failed.')

  const { data: isModerator, error: moderatorError } = await moderator.db.rpc('is_vudesk_moderator')
  if (moderatorError) throw new Error(`Moderator allowlist check failed: ${moderatorError.message}`)
  assert(isModerator === true, 'The staging moderator account is not in the moderator allowlist.')
  console.log('PASS: temporary staging moderator identity is authenticated and allowlisted.')

  const { data: queue, error: queueError } = await moderator.db.rpc('get_vudesk_moderation_reports', { p_limit: 200 })
  if (queueError) throw new Error(`Moderator report queue failed: ${queueError.message}`)
  assert(Array.isArray(queue), 'Moderator report queue did not return a list.')
  console.log('PASS: moderator can retrieve the restricted report queue.')

  const { data: job, error: jobError } = await target.db.from('jobs').insert({
    poster_id: target.user.id,
    title: `[AUTOMATED MODERATION TEST] ${new Date().toISOString()}`,
    category: 'graphics_branding',
    description: 'Disposable staging-only listing used to test moderator report review. No real work is offered.',
    status: 'open',
  }).select('id').single()
  if (jobError || !job) throw new Error(`Could not create disposable moderation test listing: ${jobError?.message ?? 'no row returned'}`)
  testJobId = job.id
  console.log('PASS: disposable moderation test listing created.')

  async function submitReport(targetType, targetId, details) {
    // The reports table intentionally denies direct SELECT, including after INSERT.
    // Submit without requesting a returned row, then resolve its ID through the
    // moderator-only queue using the unique details value for this test fixture.
    const { error } = await reporter.db.from('reports').insert({
      reporter_id: reporter.user.id,
      target_type: targetType,
      target_id: targetId,
      reason: 'other',
      details,
    })
    if (error) throw new Error(`Could not submit staging ${targetType} report: ${error.message}`)

    const { data: reports, error: queueError } = await moderator.db.rpc('get_vudesk_moderation_reports', {
      p_limit: 200,
      p_offset: 0,
    })
    if (queueError) throw new Error(`Could not locate submitted staging report in moderator queue: ${queueError.message}`)
    const submitted = reports?.find(report =>
      report.reporter_id === reporter.user.id &&
      report.target_type === targetType &&
      report.target_id === targetId &&
      report.details === details
    )
    if (!submitted?.id) {
      throw new Error(`Submitted staging ${targetType} report was not found in the first moderator queue page.`)
    }
    reportIds.push(submitted.id)
    return submitted.id
  }

  const jobReportId = await submitReport('job', testJobId, 'Automated staging fixture: test moderator review and dismissal.')
  const { data: context, error: contextError } = await moderator.db.rpc('get_vudesk_report_context', { p_report_id: jobReportId })
  if (contextError) throw new Error(`Moderator report context failed: ${contextError.message}`)
  assert(context?.target_type === 'job' && context?.content?.title?.includes('[AUTOMATED MODERATION TEST]'),
    'Moderator report context did not return the expected limited job preview.')
  console.log('PASS: moderator can inspect the restricted report context.')

  const { data: reviewing, error: reviewingError } = await moderator.db.rpc('resolve_vudesk_report', {
    p_report_id: jobReportId,
    p_status: 'reviewing',
    p_moderator_notes: 'Automated staging test: reviewed.',
    p_action: 'none',
    p_suspend_days: null,
  })
  if (reviewingError) throw new Error(`Could not move report into review: ${reviewingError.message}`)
  console.log('PASS: moderator can mark a report as reviewing.')

  const { data: refreshedQueue, error: refreshedQueueError } = await moderator.db.rpc('get_vudesk_moderation_reports', { p_limit: 200 })
  if (refreshedQueueError) throw new Error(`Could not refresh moderation queue: ${refreshedQueueError.message}`)
  assert(refreshedQueue.some(report => report.id === jobReportId && report.status === 'reviewing'),
    'Reviewed report was not reflected in the moderator queue.')

  const { error: dismissError } = await moderator.db.rpc('resolve_vudesk_report', {
    p_report_id: jobReportId,
    p_status: 'dismissed',
    p_moderator_notes: 'Automated staging test: dismissal path verified.',
    p_action: 'none',
    p_suspend_days: null,
  })
  if (dismissError) throw new Error(`Could not dismiss staging report: ${dismissError.message}`)
  console.log('PASS: moderator can dismiss a report and the queue reflects the review state.')

  const userReportId = await submitReport('user', target.user.id, 'Automated staging fixture: test temporary suspension and reinstatement.')
  const { error: suspendError } = await moderator.db.rpc('resolve_vudesk_report', {
    p_report_id: userReportId,
    p_status: 'actioned',
    p_moderator_notes: 'Automated staging test only; immediately reinstated.',
    p_action: 'suspend_user',
    p_suspend_days: 1,
  })
  if (suspendError) throw new Error(`Could not apply temporary staging suspension: ${suspendError.message}`)
  console.log('PASS: moderator can apply an audited temporary account suspension.')

  const { data: suspended, error: suspendedError } = await moderator.db.rpc('get_vudesk_active_suspensions')
  if (suspendedError) throw new Error(`Could not retrieve active suspensions: ${suspendedError.message}`)
  const suspension = suspended.find(item => item.user_id === target.user.id)
  assert(suspension?.id, 'Newly suspended staging account was not returned by the active-suspensions RPC.')

  const { error: reinstateError } = await moderator.db.rpc('reinstate_vudesk_user', {
    p_suspension_id: suspension.id,
    p_moderator_notes: 'Automated staging test: immediately reinstated after verifying suspension.',
  })
  if (reinstateError) throw new Error(`Could not reinstate staging test account: ${reinstateError.message}`)

  const { data: stillSuspended, error: finalSuspensionError } = await moderator.db.rpc('get_vudesk_active_suspensions')
  if (finalSuspensionError) throw new Error(`Could not verify reinstatement: ${finalSuspensionError.message}`)
  assert(!stillSuspended.some(item => item.id === suspension.id), 'Reinstated account still appears in active suspensions.')
  const { data: accountSuspended, error: accountSuspendedError } = await moderator.db.rpc('is_vudesk_account_suspended', { p_user_id: target.user.id })
  if (accountSuspendedError) throw new Error(`Could not verify account suspension state: ${accountSuspendedError.message}`)
  assert(accountSuspended === false, 'Test account remains suspended after reinstatement.')
  console.log('PASS: active suspension is listed, reinstatement is audited, and the account is no longer suspended.')
} finally {
  if (testJobId) {
    const { error } = await target.db.from('jobs').update({ status: 'closed' }).eq('id', testJobId)
    if (error) console.error(`CLEANUP WARNING: close test listing ${testJobId} manually: ${error.message}`)
    else console.log(`CLEANUP: disposable moderation test listing ${testJobId} closed.`)
  }
  await Promise.all([moderator.db.auth.signOut(), reporter.db.auth.signOut(), target.db.auth.signOut()])
}

console.log('Staging moderator report queue, context, review, dismissal, suspension and reinstatement tests passed.')
