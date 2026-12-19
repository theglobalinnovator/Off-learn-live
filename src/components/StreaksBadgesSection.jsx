import { useMemo, useState } from 'react'
import {
  Flame,
  Award,
  Trophy,
  Users,
  CheckCircle2,
  Lock,
  Plus,
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription } from './ui/card'
import { Badge } from './ui/badge'
import { Button } from './ui/button'

const WEEKLY_REWARDS = [
  { rank: 1, title: 'Gold Scholar Pack + 500 XP', requirement: 'Top weekly XP in cohort' },
  { rank: 2, title: 'Silver Streak Shield + 300 XP', requirement: '2nd highest weekly XP' },
  { rank: 3, title: 'Bronze Focus Badge + 150 XP', requirement: '3rd highest weekly XP' },
]

export default function StreaksBadgesSection({
  session,
  stats,
  badges = [],
  docsCount = 0,
  onJoinClassroom,
  onClaimReward,
}) {
  const [classCode, setClassCode] = useState('')
  const [classTitle, setClassTitle] = useState('')
  const [statusMsg, setStatusMsg] = useState('')

  const classrooms = stats?.classrooms || []
  const claimedWeek = stats?.claimedWeeklyRewardWeek || ''

  const currentWeekKey = useMemo(() => {
    const now = new Date()
    const startOfYear = new Date(now.getFullYear(), 0, 1)
    const week = Math.ceil(
      ((now - startOfYear) / 86400000 + startOfYear.getDay() + 1) / 7
    )
    return `${now.getFullYear()}-W${week}`
  }, [])

  const leaders = useMemo(() => {
    const userPoints = stats?.points || 0
    const base = [
      { name: 'Amina K.', course: '300L EEE', points: 420, streak: 9 },
      { name: 'Tunde O.', course: '300L MEE', points: 310, streak: 6 },
      {
        name: session?.name || 'You',
        course: session?.level || '300L',
        points: userPoints,
        streak: stats?.streakDays || 0,
        isUser: true,
      },
      { name: 'Zainab M.', course: '300L CHE', points: 185, streak: 4 },
    ]
    return base.sort((a, b) => b.points - a.points)
  }, [session?.name, session?.level, stats?.points, stats?.streakDays])

  const userRank = leaders.findIndex((l) => l.isUser) + 1
  const canClaimReward =
    userRank >= 1 && userRank <= 3 && claimedWeek !== currentWeekKey

  function handleCreateOrJoinClass(e) {
    e.preventDefault()
    const cleanCode = classCode.trim().toUpperCase()
    if (!cleanCode) return
    onJoinClassroom?.({
      code: cleanCode,
      title: classTitle.trim() || `${cleanCode} Study Room`,
      docsCount,
    })
    setClassCode('')
    setClassTitle('')
    setStatusMsg(`Joined classroom "${cleanCode}" offline.`)
  }

  function handleClaim() {
    if (!canClaimReward) return
    const reward = WEEKLY_REWARDS[userRank - 1]
    onClaimReward?.({
      weekKey: currentWeekKey,
      rank: userRank,
      bonusPoints: userRank === 1 ? 500 : userRank === 2 ? 300 : 150,
    })
    setStatusMsg(`Claimed ${reward.title} for ${currentWeekKey}.`)
  }

  return (
    <div className="space-y-8">
      <Card className="p-7">
        <CardHeader className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Flame className="h-5 w-5 text-amber" /> Streaks &amp; Badges
              </CardTitle>
              <CardDescription>
                Daily consistency, study minutes, and milestones tracked offline.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="amber">{stats?.streakDays || 0}d current streak</Badge>
              <Badge variant="outline">Best: {stats?.bestStreak || 0}d</Badge>
            </div>
          </div>
        </CardHeader>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {badges.map((b) => (
            <div
              key={b.id}
              className={`flex items-start justify-between gap-3 rounded-2xl border p-4 ${
                b.unlocked
                  ? 'border-green/35 bg-green/10'
                  : 'border-white/10 bg-navy/50 opacity-75'
              }`}
            >
              <div>
                <p className="text-sm font-bold text-surface">{b.title}</p>
                <p className="mt-1 text-xs text-muted">{b.desc}</p>
              </div>
              {b.unlocked ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-green" />
              ) : (
                <Lock className="h-4 w-4 shrink-0 text-muted" />
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-7">
        <CardHeader className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Trophy className="h-5 w-5 text-amber" /> Top Weekly Leadership Rewards
              </CardTitle>
              <CardDescription>
                Cohort standings ({currentWeekKey}) — finish in the top 3 to unlock weekly rewards.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={!canClaimReward}
              onClick={handleClaim}
            >
              <Award className="h-3.5 w-3.5" />
              {claimedWeek === currentWeekKey
                ? 'Reward claimed'
                : userRank <= 3
                  ? `Claim #${userRank} reward`
                  : `Rank #${userRank} (Top 3 to claim)`}
            </Button>
          </div>
        </CardHeader>

        <div className="grid gap-4 md:grid-cols-3">
          {WEEKLY_REWARDS.map((r) => (
            <div
              key={r.rank}
              className="rounded-2xl border border-amber/25 bg-navy/60 p-5"
            >
              <Badge variant="amber">#{r.rank} Weekly Tier</Badge>
              <h3 className="mt-3 text-base font-bold text-surface">{r.title}</h3>
              <p className="mt-1 text-xs text-muted">{r.requirement}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 space-y-2">
          {leaders.map((row, idx) => (
            <div
              key={`${row.name}-${idx}`}
              className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs ${
                row.isUser
                  ? 'border-amber/40 bg-amber/10 text-surface'
                  : 'border-white/10 bg-navy/45 text-muted'
              }`}
            >
              <span className="font-semibold">
                #{idx + 1} {row.name} • <span className="font-normal">{row.course}</span>
              </span>
              <span className="font-bold text-amber">
                {row.points} pts • {row.streak}d
              </span>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-7">
        <CardHeader className="mb-5">
          <CardTitle className="flex items-center gap-2 text-xl">
            <Users className="h-5 w-5 text-amber" /> Classroom Spaces
          </CardTitle>
          <CardDescription>
            Join or create a class room code to group shared packs, Q&amp;A threads, and cohort streaks.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleCreateOrJoinClass} className="mb-4 grid gap-2.5 sm:grid-cols-3">
          <input
            type="text"
            value={classCode}
            onChange={(e) => setClassCode(e.target.value)}
            placeholder="Room code (e.g. GET307-A)"
            className="rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface"
          />
          <input
            type="text"
            value={classTitle}
            onChange={(e) => setClassTitle(e.target.value)}
            placeholder="Course / group name (optional)"
            className="rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface"
          />
          <Button type="submit" size="sm">
            <Plus className="h-3.5 w-3.5" /> Join / Create room
          </Button>
        </form>

        {statusMsg && (
          <p className="mb-4 rounded-xl border border-green/30 bg-green/10 px-4 py-2 text-xs font-semibold text-green">
            {statusMsg}
          </p>
        )}

        {classrooms.length === 0 ? (
          <p className="text-xs text-muted">No classrooms joined yet.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {classrooms.map((room) => (
              <div
                key={room.code}
                className="rounded-xl border border-white/10 bg-navy/55 p-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-surface">{room.title}</span>
                  <Badge variant="outline">{room.code}</Badge>
                </div>
                <p className="mt-1 text-muted">Offline roster cached • Ready for Q&amp;A sync</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}