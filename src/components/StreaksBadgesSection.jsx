import { Flame, Award, Trophy, Lock, CheckCircle2 } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription } from './ui/card'
import { Badge } from './ui/badge'
import { Button } from './ui/button'

function getIsoWeekKey() {
  const now = new Date()
  const tmp = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  const dayNum = tmp.getUTCDay() || 7
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil(((tmp - yearStart) / 86400000 + 1) / 7)
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

const WEEKLY_REWARD_TIERS = [
  {
    rank: 1,
    label: '#1 Weekly Tier',
    title: 'Gold Scholar Pack + 500 XP',
    subtitle: 'Top weekly XP in cohort',
    bonusPoints: 500,
  },
  {
    rank: 2,
    label: '#2 Weekly Tier',
    title: 'Silver Streak Shield + 300 XP',
    subtitle: '2nd highest weekly XP',
    bonusPoints: 300,
  },
  {
    rank: 3,
    label: '#3 Weekly Tier',
    title: 'Bronze Focus Badge + 150 XP',
    subtitle: '3rd highest weekly XP',
    bonusPoints: 150,
  },
]

const SAMPLE_COHORT = [
  { id: 'c-1', name: 'Amina K. • 300L EEE', points: 420, streakDays: 9 },
  { id: 'c-2', name: 'Tunde O. • 300L MEE', points: 310, streakDays: 6 },
  { id: 'c-3', name: 'Zainab M. • 300L CHE', points: 185, streakDays: 4 },
]

export default function StreaksBadgesSection({
  session,
  stats,
  badges = [],
  docsCount = 0,
  onClaimReward,
}) {
  const weekKey = getIsoWeekKey()
  const displayName = session?.name || session?.username || 'Student'
  const level = session?.level || '300L'
  const userPoints = stats?.points || 0
  const userStreak = stats?.streakDays || 0

  const standings = [
    ...SAMPLE_COHORT,
    {
      id: 'me',
      name: `${displayName} • ${level}`,
      points: userPoints,
      streakDays: userStreak,
      isMe: true,
    },
  ].sort((a, b) => b.points - a.points || b.streakDays - a.streakDays)

  const myRank = standings.findIndex((s) => s.isMe) + 1
  const rewardTier = WEEKLY_REWARD_TIERS.find((t) => t.rank === myRank)
  const alreadyClaimed = stats?.claimedWeeklyRewardWeek === weekKey

  return (
    <div className="space-y-8">
      {/* Summary */}
      <section className="grid gap-6 sm:grid-cols-3">
        <Card className="p-6">
          <div className="flex items-center justify-between text-amber">
            <span className="text-xs font-semibold uppercase tracking-wider">Current Streak</span>
            <Flame className="h-4 w-4" />
          </div>
          <p className="mt-3 font-display text-4xl font-bold text-surface">{userStreak}d</p>
          <p className="mt-1.5 text-xs text-muted">Best: {stats?.bestStreak || 0} days</p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between text-amber">
            <span className="text-xs font-semibold uppercase tracking-wider">XP Points</span>
            <Award className="h-4 w-4" />
          </div>
          <p className="mt-3 font-display text-4xl font-bold text-surface">{userPoints}</p>
          <p className="mt-1.5 text-xs text-muted">
            {docsCount} offline docs indexed
          </p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between text-green">
            <span className="text-xs font-semibold uppercase tracking-wider">Cohort Rank</span>
            <Trophy className="h-4 w-4" />
          </div>
          <p className="mt-3 font-display text-4xl font-bold text-surface">#{myRank}</p>
          <p className="mt-1.5 text-xs text-muted">Week {weekKey}</p>
        </Card>
      </section>

      {/* Badges */}
      <Card className="p-7">
        <CardHeader className="mb-5">
          <CardTitle className="text-xl">Achievements &amp; Badges</CardTitle>
          <CardDescription>Earned offline on this device as you study and test.</CardDescription>
        </CardHeader>

        <div className="grid gap-3.5 sm:grid-cols-2">
          {badges.map((b) => (
            <div
              key={b.id || b.title}
              className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-xs ${
                b.earned
                  ? 'border-green/35 bg-green/10'
                  : 'border-white/10 bg-navy/50 opacity-75'
              }`}
            >
              <div className="min-w-0">
                <p className="font-bold text-surface">{b.title}</p>
                <p className="mt-0.5 text-muted">{b.description}</p>
              </div>
              {b.earned ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-green" />
              ) : (
                <Lock className="h-4 w-4 shrink-0 text-muted" />
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Top Weekly Leadership Rewards */}
      <Card className="p-7">
        <CardHeader className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Trophy className="h-5 w-5 text-amber" />
                Top Weekly Leadership Rewards
              </CardTitle>
              <CardDescription>
                Cohort standings ({weekKey}) — finish in the top 3 to unlock weekly rewards.
              </CardDescription>
            </div>
            {rewardTier && !alreadyClaimed ? (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  onClaimReward?.({
                    weekKey,
                    bonusPoints: rewardTier.bonusPoints,
                  })
                }
              >
                Claim +{rewardTier.bonusPoints} XP
              </Button>
            ) : (
              <Badge variant="amber">
                Rank #{myRank} {alreadyClaimed ? '(Claimed)' : '(Top 3 to claim)'}
              </Badge>
            )}
          </div>
        </CardHeader>

        <div className="grid gap-4 md:grid-cols-3">
          {WEEKLY_REWARD_TIERS.map((tier) => (
            <div
              key={tier.rank}
              className="rounded-2xl border border-white/10 bg-navy/55 p-4 text-xs"
            >
              <Badge variant="amber">{tier.label}</Badge>
              <p className="mt-3 text-sm font-bold text-surface">{tier.title}</p>
              <p className="mt-1 text-muted">{tier.subtitle}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 space-y-2.5">
          {standings.map((member, idx) => (
            <div
              key={member.id}
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                member.isMe
                  ? 'border-amber/60 bg-amber/10 text-surface'
                  : 'border-white/10 bg-navy/50 text-surface/85'
              }`}
            >
              <span className="font-semibold">
                #{idx + 1} {member.name}
              </span>
              <span className="font-bold text-amber">
                {member.points} pts • {member.streakDays}d
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}