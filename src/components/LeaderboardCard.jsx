import { Trophy, Flame, BookOpen, Bot, CheckCircle2 } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription } from './ui/card'
import { Badge } from './ui/badge'

const SIMULATED_PEERS = [
  { id: 'peer-1', name: 'Sefinat B.', level: '300L', streakDays: 9, points: 420, volumeDocs: 7, volumeCbt: 5 },
  { id: 'peer-2', name: 'Abdulmalik S.', level: '300L', streakDays: 6, points: 310, volumeDocs: 5, volumeCbt: 4 },
  { id: 'peer-3', name: 'Maryam A.', level: '300L', streakDays: 4, points: 235, volumeDocs: 4, volumeCbt: 3 },
  { id: 'peer-4', name: 'Qhudus W.', level: '300L', streakDays: 2, points: 140, volumeDocs: 2, volumeCbt: 2 },
]

export default function LeaderboardCard({ session, stats = {}, docsCount = 0 }) {
  const myName = session?.name || session?.username || 'You'
  const myEntry = {
    id: 'me',
    name: `${myName} (You)`,
    level: session?.level || '300L',
    streakDays: stats.streakDays || 0,
    points: stats.points || 0,
    volumeDocs: docsCount,
    volumeCbt: stats.attempts?.length || 0,
    isMe: true,
  }

  const rows = [...SIMULATED_PEERS, myEntry].sort(
    (a, b) => b.points - a.points || b.streakDays - a.streakDays
  )

  const aiVolume = stats.aiQuestionsCount || 0
  const reviewedCount = stats.reviewedCount || 0

  return (
    <Card className="min-w-0 overflow-hidden p-5 sm:p-7">
      <CardHeader className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Trophy className="h-5 w-5 shrink-0 text-amber" />
              Class Leaderboard &amp; Study Volume
            </CardTitle>
            <CardDescription>
              Local streak &amp; volume tracking (synced with peers when online).
            </CardDescription>
          </div>
          <Badge variant="amber">Live demo</Badge>
        </div>
      </CardHeader>

      {/* Personal volume strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-navy/55 p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <BookOpen className="h-3.5 w-3.5 text-amber" /> Docs Indexed
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-surface">{docsCount}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-navy/55 p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <CheckCircle2 className="h-3.5 w-3.5 text-green" /> Reviewed
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-surface">{reviewedCount}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-navy/55 p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <Bot className="h-3.5 w-3.5 text-amber" /> AI Queries
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-surface">{aiVolume}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-navy/55 p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <Flame className="h-3.5 w-3.5 text-coral" /> Streak
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-surface">
            {stats.streakDays || 0}d
          </p>
        </div>
      </div>

      {/* Rankings */}
      <div className="space-y-2.5">
        {rows.map((r, idx) => (
          <div
            key={r.id}
            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-xs sm:px-4 ${
              r.isMe
                ? 'border-amber/50 bg-amber/10'
                : 'border-white/10 bg-navy/55'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  idx === 0
                    ? 'bg-amber text-navy'
                    : 'border border-white/15 bg-navy text-muted'
                }`}
              >
                {idx + 1}
              </span>
              <div className="min-w-0">
                <p className={`truncate text-sm font-bold ${r.isMe ? 'text-amber' : 'text-surface'}`}>
                  {r.name}
                </p>
                <p className="truncate text-[11px] text-muted">
                  {r.level} • {r.volumeDocs} docs • {r.volumeCbt} CBTs
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
              <Badge variant={r.isMe ? 'amber' : 'outline'}>{r.points} pts</Badge>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-coral">
                <Flame className="h-3 w-3" /> {r.streakDays}d
              </span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}