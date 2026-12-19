import { useState } from 'react'
import { NavLink, Link } from 'react-router-dom'
import {
  LayoutDashboard,
  BookOpen,
  Timer,
  Flame,
  Crown,
  PenTool,
  FolderKanban,
  Inbox,
  UserCheck,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
} from 'lucide-react'
import { Button } from './ui/button'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/courses', label: 'Courses & Saved Q&A', icon: BookOpen },
  { to: '/dashboard/cbt', label: 'Timed CBT', icon: Timer },
  { to: '/dashboard/plan', label: 'Weak Topics & Plan', icon: FolderKanban },
  { to: '/dashboard/badges', label: 'Streaks & Badges', icon: Flame },
  { to: '/dashboard/board', label: 'AI Board', icon: PenTool },
  { to: '/dashboard/subscription', label: 'Subscription', icon: Crown },
  { to: '/dashboard/sources', label: 'Sources & Class Pack', icon: FolderKanban },
  { to: '/dashboard/outbox', label: 'Q&A Outbox', icon: Inbox, badge: true },
]

export default function DashboardSidebar({
  collapsed,
  onToggle,
  session,
  onLogout,
  outboxCount = 0,
}) {
  const [mobileOpen, setMobileOpen] = useState(false)

  const content = (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-2">
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-widest text-amber">
                Features
              </p>
              <p className="mt-0.5 truncate text-sm font-bold text-surface">
                {session?.name || 'Student'}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-navy/70 text-muted transition hover:border-amber/40 hover:text-surface md:flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-navy/70 text-muted md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-1.5" aria-label="Dashboard sections">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-amber text-navy shadow-sm'
                    : 'text-surface/80 hover:bg-white/5 hover:text-surface'
                }`
              }
            >
              <span className="flex min-w-0 items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{label}</span>}
              </span>
              {!collapsed && badge && outboxCount > 0 && (
                <span className="rounded-full bg-coral px-2 py-0.5 text-[10px] font-bold text-white">
                  {outboxCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="space-y-2.5 border-t border-white/10 pt-4">
        <Link
          to="/dashboard/account"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-surface/80 transition hover:bg-white/5 hover:text-surface"
        >
          <UserCheck className="h-4 w-4 shrink-0 text-amber" />
          {!collapsed && (
            <span className="truncate">Account ({session?.level || '300L'})</span>
          )}
        </Link>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onLogout}
          className="w-full justify-center"
        >
          <LogOut className="h-3.5 w-3.5" />
          {!collapsed && <span>Log out</span>}
        </Button>
      </div>
    </div>
  )

  return (
    <>
      <div className="flex items-center justify-between md:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-navy-soft px-3.5 py-2 text-xs font-semibold text-surface"
        >
          <Menu className="h-4 w-4 text-amber" /> Menu
        </button>
      </div>

      <aside
        className={`hidden shrink-0 rounded-3xl border border-white/10 bg-navy-soft/85 p-5 md:block ${
          collapsed ? 'w-[84px]' : 'w-64'
        }`}
      >
        <div className="sticky top-24">{content}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-white/10 bg-navy-soft p-5">
            {content}
          </aside>
        </div>
      )}
    </>
  )
}