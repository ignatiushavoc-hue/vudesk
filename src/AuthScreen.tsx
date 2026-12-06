import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, Eye, EyeOff } from 'lucide-react'
import { supabase } from './lib/supabase'

type AuthScreenProps = { onAuthenticated: () => void }

export default function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('signup')
  const [displayName, setDisplayName] = useState('')
  const [imvuUsername, setImvuUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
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
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: displayName.trim(),
              imvu_username: imvuUsername.trim(),
            },
          },
        })
        if (signUpError) throw signUpError

        if (data.session) {
          onAuthenticated()
        } else {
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
        onAuthenticated()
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
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim())
      if (resetError) throw resetError
      setMessage('If an account exists for that email, a password reset link will be sent.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to request a password reset.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-screen">
    <header className="auth-header">
      <a className="auth-brand" href="/" aria-label="VUDesk home"><img src="/assets/image%20logo.png" alt="VUDesk" /></a>
      <span>Commission management for IMVU</span>
    </header>
    <section className="auth-layout">
      <div className="auth-intro">
        <span className="auth-kicker">YOUR WORKSPACE, IN ORDER</span>
        <h1>Keep every commission<br/>moving forward.</h1>
        <p>Manage clients, track progress and keep your creative work organised in one place.</p>
        <div className="auth-footnote">Independent platform for the IMVU community. Not affiliated with IMVU.</div>
      </div>
      <section className="auth-panel" aria-labelledby="auth-title">
        <div className="auth-tabs" role="tablist" aria-label="Account access">
          <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setError(''); setMessage('') }}>Create account</button>
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); setMessage('') }}>Sign in</button>
        </div>
        <div className="auth-heading">
          <span className="auth-kicker">{mode === 'signup' ? 'GET STARTED' : 'WELCOME BACK'}</span>
          <h2 id="auth-title">{mode === 'signup' ? 'Create your account' : 'Sign in to VUDesk'}</h2>
          <p>{mode === 'signup' ? 'One account for your work as a creator and a client.' : 'Pick up where you left off.'}</p>
        </div>
        <form className="auth-form" onSubmit={submit}>
          {mode === 'signup' && <>
            <label>Display name<input autoComplete="name" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="How should we address you?" required maxLength={60}/></label>
            <label>IMVU username<input autoComplete="off" value={imvuUsername} onChange={e => setImvuUsername(e.target.value)} placeholder="Your IMVU username" required maxLength={30}/></label>
          </>}
          <label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required/></label>
          <label>Password<span className="auth-password"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'} minLength={8} required/><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
          {mode === 'login' && <button type="button" className="auth-forgot" onClick={resetPassword} disabled={busy}>Forgot password?</button>}
          {error && <p className="auth-alert error" role="alert">{error}</p>}
          {message && <p className="auth-alert success" role="status">{message}</p>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'} {!busy && <ArrowUpRight size={17}/>}</button>
        </form>
        <p className="auth-switch">{mode === 'signup' ? 'Already have an account?' : 'New to VUDesk?'} <button type="button" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setError(''); setMessage('') }}>{mode === 'signup' ? 'Sign in' : 'Create an account'}</button></p>
      </section>
    </section>
  </main>
}
