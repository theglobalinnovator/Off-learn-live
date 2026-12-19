import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, LogOut, ShieldAlert, UserCheck } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Badge } from '../components/ui/badge'
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/card'
import {
  getSession,
  loginUser,
  logoutUser,
  signUpUser,
} from '../lib/auth'

export default function AuthPage({ mode = 'login' }) {
  const navigate = useNavigate()
  const [session, setSession] = useState(() => getSession())
  const [form, setForm] = useState({
    name: '',
    username: '',
    password: '',
    level: '300L',
    role: 'Student',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const isSignup = mode === 'signup'

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const nextSession = isSignup
        ? await signUpUser(form)
        : await loginUser({ username: form.username, password: form.password })
      setSession(nextSession)
      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Authentication failed.')
    } finally {
      setBusy(false)
    }
  }

  function handleLogout() {
    logoutUser()
    setSession(null)
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-12">
      <Card>
        <CardHeader>
          <div className="mb-2 flex items-center justify-between gap-2">
            <Badge variant="amber">Local-only prototype</Badge>
            <Link to="/" className="text-xs font-semibold text-muted hover:text-amber">
              Back to Home
            </Link>
          </div>
          <CardTitle className="text-2xl">
            {isSignup ? 'Create your Offlearn account' : 'Sign in to Offlearn'}
          </CardTitle>
          <CardDescription>
            Create an account on this device. Passwords are hashed locally in the browser; no server sync yet.
          </CardDescription>
        </CardHeader>

        {session ? (
          <div className="space-y-4 rounded-xl border border-green/30 bg-green/10 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-green">
              <UserCheck className="h-4 w-4" />
              Signed in as {session.name} (@{session.username})
            </div>
            <p className="text-xs text-muted">
              Level: {session.level} • Role: {session.role}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button type="button" onClick={() => navigate('/dashboard')}>
                Open dashboard <ArrowRight className="h-4 w-4" />
              </Button>
              <Button type="button" variant="outline" onClick={handleLogout}>
                <LogOut className="h-4 w-4" /> Log out
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignup && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-surface/85">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-white/15 bg-navy/70 px-3.5 py-2.5 text-sm text-surface outline-none focus:border-amber"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-surface/85">
                Username
              </label>
              <input
                type="text"
                required
                value={form.username}
                onChange={(e) => updateField('username', e.target.value)}
                placeholder="Choose a username"
                className="w-full rounded-xl border border-white/15 bg-navy/70 px-3.5 py-2.5 text-sm text-surface outline-none focus:border-amber"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-surface/85">
                Password
              </label>
              <input
                type="password"
                required
                value={form.password}
                onChange={(e) => updateField('password', e.target.value)}
                placeholder="At least 4 characters"
                className="w-full rounded-xl border border-white/15 bg-navy/70 px-3.5 py-2.5 text-sm text-surface outline-none focus:border-amber"
              />
            </div>

            {isSignup && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-surface/85">
                    Level
                  </label>
                  <select
                    value={form.level}
                    onChange={(e) => updateField('level', e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-navy/70 px-3 py-2.5 text-sm text-surface outline-none focus:border-amber"
                  >
                    <option value="100L">100L</option>
                    <option value="200L">200L</option>
                    <option value="300L">300L</option>
                    <option value="400L">400L</option>
                    <option value="500L">500L</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-surface/85">
                    Role
                  </label>
                  <select
                    value={form.role}
                    onChange={(e) => updateField('role', e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-navy/70 px-3 py-2.5 text-sm text-surface outline-none focus:border-amber"
                  >
                    <option value="Student">Student</option>
                    <option value="Study Group Lead">Study Group Lead</option>
                    <option value="Mentor">Mentor</option>
                  </select>
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-coral/40 bg-coral/15 px-3.5 py-2.5 text-xs font-medium text-coral">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-1">
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving...' : isSignup ? 'Create account' : 'Sign in'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </form>
        )}

        <div className="mt-5 border-t border-white/10 pt-4 text-xs text-muted">
          {isSignup ? (
            <>
              Already have a local account?{' '}
              <Link to="/login" className="font-semibold text-amber hover:underline">
                Sign in
              </Link>
            </>
          ) : (
            <>
              Need a local account?{' '}
              <Link to="/signup" className="font-semibold text-amber hover:underline">
                Sign up
              </Link>
            </>
          )}
        </div>
      </Card>
    </div>
  )
}