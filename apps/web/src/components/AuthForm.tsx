import { type FormEvent, useId, useState } from 'react'
import { logIn, signUp } from '../api/client.ts'
import type { Session } from '../auth/session.ts'

interface Props {
  onSession: (session: Session) => void
}

/** Log in or sign up, in place, without leaving the match. */
export function AuthForm({ onSession }: Props) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const id = useId()

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get('email') ?? '')
    const password = String(form.get('password') ?? '')
    const name = String(form.get('name') ?? '')
    setSending(true)
    setError(null)
    try {
      onSession(mode === 'login' ? await logIn({ email, password }) : await signUp({ name, email, password }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setSending(false)
    }
  }

  const switchTo = (next: 'login' | 'signup') => {
    setMode(next)
    setError(null)
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit} aria-busy={sending}>
      <p className="panel-state">
        {mode === 'login' ? 'Log in to predict overs and climb the leaderboard.' : 'Create a free fan account.'}
      </p>
      {mode === 'signup' && (
        <label htmlFor={`${id}-name`}>
          Name
          <input id={`${id}-name`} name="name" autoComplete="name" required maxLength={80} />
        </label>
      )}
      <label htmlFor={`${id}-email`}>
        Email
        <input id={`${id}-email`} name="email" type="email" autoComplete="email" required maxLength={254} />
      </label>
      <label htmlFor={`${id}-password`}>
        Password
        <input
          id={`${id}-password`}
          name="password"
          type="password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          required
          minLength={mode === 'signup' ? 8 : undefined}
          maxLength={128}
        />
      </label>
      {error && (
        <p className="panel-state error" role="alert">
          {error}
        </p>
      )}
      <div className="auth-actions">
        <button type="submit" disabled={sending}>
          {sending ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}
        </button>
        <button
          type="button"
          className="link-button"
          onClick={() => switchTo(mode === 'login' ? 'signup' : 'login')}
        >
          {mode === 'login' ? 'New here? Sign up' : 'Have an account? Log in'}
        </button>
      </div>
    </form>
  )
}
