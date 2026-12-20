import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, Eye, EyeOff } from 'lucide-react'
import { supabase } from './lib/supabase'
import ThemedSelect from './ThemedSelect'

const LEGAL_TERMS_VERSION = 'v1'
const LEGAL_PRIVACY_VERSION = 'v1'

type AuthMode = 'login' | 'signup' | 'recovery'
type AuthScreenProps = { onAuthenticated: (mode: AuthMode) => void; initialMode?: AuthMode; onBack?: () => void; drawer?: boolean }

export default function AuthScreen({ onAuthenticated, initialMode = 'signup', onBack, drawer = false }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [displayName, setDisplayName] = useState('')
  const [imvuUsername, setImvuUsername] = useState('')
  const [birthMonth, setBirthMonth] = useState('')
  const [birthDay, setBirthDay] = useState('')
  const [birthYear, setBirthYear] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) {
      setError('Authentication is not configured. Check the VUDesk deployment environment variables.')
      return
    }

    setBusy(true)
    setMessage('')
    setError('')

    try {
      let dateOfBirth = ''
      if (mode === 'signup') {
        if (!acceptedTerms) throw new Error('Please read and accept the Terms of Service and Privacy Policy to create an account.')
        dateOfBirth = birthMonth && birthDay && /^\d{4}$/.test(birthYear)
          ? `${birthYear}-${birthMonth}-${birthDay.padStart(2, '0')}`
          : ''
        const [year, month, day] = dateOfBirth.split('-').map(Number)
        const birthday = new Date(year, month - 1, day)
        const validDate = Boolean(dateOfBirth) && birthday.getFullYear() === year && birthday.getMonth() === month - 1 && birthday.getDate() === day && year >= 1900 && year <= new Date().getFullYear()
        const today = new Date()
        let declaredAge = validDate ? today.getFullYear() - year : 0
        const birthdayNotReached = validDate && (today.getMonth() < month - 1 || (today.getMonth() === month - 1 && today.getDate() < day))
        if (birthdayNotReached) declaredAge -= 1
        if (!validDate) throw new Error('Enter a valid date of birth.')
        if (declaredAge < 18) throw new Error('VUDesk is only available to people aged 18 or older.')
      }

      if (mode === 'recovery') {
        if (password !== confirmPassword) throw new Error('The passwords do not match.')
        const { error: updateError } = await supabase.auth.updateUser({ password })
        if (updateError) throw updateError
        setMessage('Your password has been updated.')
        onAuthenticated('recovery')
      } else if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: displayName.trim(),
              imvu_username: imvuUsername.trim(),
              date_of_birth: dateOfBirth,
              accepted_terms_version: LEGAL_TERMS_VERSION,
              accepted_privacy_version: LEGAL_PRIVACY_VERSION,
            },
          },
        })
        if (signUpError) throw signUpError

        if (data.session) {
          onAuthenticated('signup')
        } else {
          try { window.sessionStorage.setItem('vudesk-pending-first-signin', '1') } catch { /* Storage can be unavailable in private browsing. */ }
          setMessage('Account created. Check your email for a confirmation link before signing in.')
          setMode('login')
          setPassword('')
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (signInError) throw signInError
        onAuthenticated('login')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function resetPassword() {
    if (!supabase) return
    if (!email.trim()) {
      setError('Enter your email address first.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      })
      if (resetError) throw resetError
      setMessage('If an account exists for that email, a password reset link will be sent.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to request a password reset.')
    } finally {
      setBusy(false)
    }
  }

  return <div className={`auth-screen${drawer ? ' auth-in-drawer' : ''}`}>
    {!drawer && <header className="auth-header">
      <div className="auth-brand"><img className="auth-logo auth-logo-dark" src="/assets/image and text colour logo.png" alt="VUDesk" /><img className="auth-logo-light auth-logo-light-asset" src="/assets/image and text light mode logo.png" alt="VUDesk" /></div>
      <div className="auth-header-group">
        <button className="auth-back" type="button" onClick={onBack} disabled={!onBack}>← Back to VUDesk</button>
        <span className="auth-header-tagline">IMVU creative jobs</span>
      </div>
    </header>}
    <section className="auth-layout">
      {!drawer && <div className="auth-intro">
        <h1>Find creative work.<br/>Post a job.</h1>
        <p>Use your account to apply for jobs, post listings and message creators.</p>
        <div className="auth-footnote">An independent platform for the IMVU community. Not affiliated with IMVU.</div>
      </div>}
      <section className="auth-panel" aria-labelledby="auth-title">
        {mode !== 'recovery' && <div className="auth-tabs" role="tablist" aria-label="Account access">
          <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setError(''); setMessage('') }}>Create account</button>
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); setMessage('') }}>Sign in</button>
        </div>}
        <div className="auth-heading">
          <h2 id="auth-title">{mode === 'signup' ? 'Create your account' : mode === 'recovery' ? 'Choose a new password' : 'Sign in to VUDesk'}</h2>
          <p>{mode === 'signup' ? 'One account to post opportunities and find creative work.' : mode === 'recovery' ? 'Use a new password to secure your account.' : 'Sign in to continue.'}</p>
        </div>
        <form className="auth-form" onSubmit={submit}>
          {mode === 'signup' && <>
            <label>Display name<input autoComplete="name" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="How should we address you?" required maxLength={60}/></label>
            <label>IMVU username<input autoComplete="off" value={imvuUsername} onChange={e => setImvuUsername(e.target.value)} placeholder="Your IMVU username" required maxLength={30}/></label>
          <fieldset className="auth-birthday-fieldset"><legend>Date of birth</legend><div className="auth-birthday-inputs"><div className="auth-birthday-month"><span>Month</span><ThemedSelect ariaLabel="Birth month" value={birthMonth} onChange={setBirthMonth} options={[{ value: '', label: 'Month' }, ...['January','February','March','April','May','June','July','August','September','October','November','December'].map((month, index) => ({ label: month, value: String(index + 1).padStart(2, '0') }))]}/></div><label>Day<input type="text" inputMode="numeric" autoComplete="bday-day" value={birthDay} onChange={e => setBirthDay(e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="DD" pattern="[0-9]{1,2}" maxLength={2} required/></label><label>Year<input type="text" inputMode="numeric" autoComplete="bday-year" value={birthYear} onChange={e => setBirthYear(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="YYYY" pattern="[0-9]{4}" maxLength={4} required/></label></div><small className="auth-age-note">VUDesk is an adults-only creative job board. You must be 18 or older to post jobs, apply and use account features. Your date of birth is private and is not shown on your profile; entering it is not independent age verification.</small></fieldset>
          </>}
          {mode !== 'recovery' && <label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required/></label>}
          <label>{mode === 'recovery' ? 'New password' : 'Password'}<span className="auth-password"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' || mode === 'recovery' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === 'login' ? 'Your password' : 'At least 8 characters'} minLength={8} required/><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
          {mode === 'recovery' && <label>Confirm new password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Enter the new password again" minLength={8} required/></label>}
          {mode === 'login' && <button type="button" className="auth-forgot" onClick={resetPassword} disabled={busy}>Forgot password?</button>}
          {error && <p className="auth-alert error" role="alert">{error}</p>}
          {message && <p className="auth-alert success" role="status">{message}</p>}
          {mode === 'signup' && <label className="auth-legal-consent"><input type="checkbox" checked={acceptedTerms} onChange={event => setAcceptedTerms(event.target.checked)} required/><span><strong>I agree to the <a href="/terms" target="_blank" rel="noreferrer">Terms of Service</a> and acknowledge the <a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>.</strong></span></label>}
          <button className="auth-submit" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Working…' : mode === 'signup' ? 'Create account' : mode === 'recovery' ? 'Update password' : 'Sign in'} {busy ? <span className="button-spinner" aria-hidden="true"/> : <ArrowUpRight size={17}/>}</button>
        </form>
        {mode !== 'recovery' && <p className="auth-switch">{mode === 'signup' ? 'Already have an account?' : 'New to VUDesk?'} <button type="button" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setError(''); setMessage('') }}>{mode === 'signup' ? 'Sign in' : 'Create an account'}</button></p>}
      </section>
    </section>
  </div>
}
