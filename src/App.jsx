import { useState } from 'react'
import { Routes, Route, Link, useNavigate } from 'react-router-dom'
import OnlineBadge from './components/OnlineBadge'
import Home from './pages/Home'
import AuthPage from './pages/AuthPage'
import Dashboard from './pages/Dashboard'
import CourseDetail from './pages/CourseDetail'
import { getSession, logoutUser } from './lib/auth'

function NotFound() {
  return (
    <div className="mx-auto max-w-[1440px] px-6 py-16 lg:px-10">
      <h1 className="text-4xl font-bold text-surface">Page not found</h1>
      <p className="mt-3 text-muted">
        <Link to="/" className="font-semibold text-amber hover:underline">
          Go back home
        </Link>
      </p>
    </div>
  )
}

export default function App() {
  const navigate = useNavigate()
  const [session, setSession] = useState(() => getSession())

  function handleLogout() {
    logoutUser()
    setSession(null)
    navigate('/login')
  }

  function handleUpdateSession(nextSession) {
    setSession(nextSession)
    try {
      localStorage.setItem('offlearn_session', JSON.stringify(nextSession))
    } catch {
      // Ignore storage quota errors
    }
  }

  return (
    <div className="min-h-screen bg-navy text-surface">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-navy/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4 px-6 py-4 lg:px-10">
          <Link
            to="/"
            className="inline-flex shrink-0 items-center overflow-hidden"
            aria-label="Offlearn home"
          >
            <img
              src="/offlearn-logo-dark.svg"
              alt="Offlearn"
              style={{ height: '36px', width: 'auto', maxWidth: '180px', display: 'block' }}
            />
          </Link>
          <div className="flex items-center gap-3">
            {session && (
              <Link
                to="/dashboard"
                className="rounded-xl border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-surface hover:bg-white/10"
              >
                Dashboard
              </Link>
            )}
            <OnlineBadge />
          </div>
        </div>
      </header>

      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route
            path="/login"
            element={<AuthPage mode="login" onAuthSuccess={(s) => setSession(s)} />}
          />
          <Route
            path="/signup"
            element={<AuthPage mode="signup" onAuthSuccess={(s) => setSession(s)} />}
          />
          <Route
            path="/dashboard"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="overview"
              />
            }
          />
          <Route
            path="/dashboard/courses"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="courses"
              />
            }
          />
          <Route
            path="/dashboard/courses/:courseId"
            element={<CourseDetail session={session} />}
          />
          <Route
            path="/dashboard/cbt"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="cbt"
              />
            }
          />
          <Route
            path="/dashboard/plan"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="plan"
              />
            }
          />
          <Route
            path="/dashboard/badges"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="badges"
              />
            }
          />
          <Route
            path="/dashboard/streaks"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="streaks"
              />
            }
          />
          <Route
            path="/dashboard/board"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="board"
              />
            }
          />
          <Route
            path="/dashboard/subscription"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="subscription"
              />
            }
          />
          <Route
            path="/dashboard/billing"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="billing"
              />
            }
          />
          <Route
            path="/dashboard/account"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="account"
              />
            }
          />
          <Route
            path="/dashboard/sources"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="sources"
              />
            }
          />
          <Route
            path="/dashboard/outbox"
            element={
              <Dashboard
                session={session}
                onLogout={handleLogout}
                onUpdateSession={handleUpdateSession}
                section="outbox"
              />
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  )
}