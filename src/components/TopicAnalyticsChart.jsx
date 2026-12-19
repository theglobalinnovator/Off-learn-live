import { useMemo } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  CartesianGrid,
} from 'recharts'
import { Card, CardHeader, CardTitle, CardDescription } from './ui/card'

function getBarColor(score) {
  if (score < 65) return '#FF6B6B'
  if (score < 78) return '#FFB703'
  return '#3FBF8A'
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="rounded-xl border border-white/15 bg-navy px-3.5 py-2.5 text-xs shadow-xl">
      <p className="font-bold text-surface">{row.topic}</p>
      <p className="mt-0.5 text-muted">
        Mastery: <span className="font-semibold text-amber">{row.score}%</span>
      </p>
    </div>
  )
}

export default function TopicAnalyticsChart({ topicAccuracy = {} }) {
  const data = useMemo(
    () =>
      Object.entries(topicAccuracy).map(([topic, score]) => ({
        topic,
        score: Number(score) || 0,
      })),
    [topicAccuracy]
  )

  const avg = useMemo(() => {
    if (!data.length) return 0
    return Math.round(data.reduce((sum, d) => sum + d.score, 0) / data.length)
  }, [data])

  return (
    <Card className="p-7">
      <CardHeader className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-xl">Topic Analytics &amp; Mastery</CardTitle>
            <CardDescription>
              Interactive Recharts view • Updated locally after each CBT run.
            </CardDescription>
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <span className="rounded-full border border-white/10 bg-navy/70 px-3 py-1 text-surface">
              Avg: {avg}%
            </span>
            <span className="inline-flex items-center gap-1.5 text-coral">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF6B6B]" /> &lt;65%
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FFB703]" /> 65–77%
            </span>
            <span className="inline-flex items-center gap-1.5 text-green">
              <span className="h-2.5 w-2.5 rounded-full bg-[#3FBF8A]" /> 78%+
            </span>
          </div>
        </div>
      </CardHeader>

      <div className="h-[380px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
          >
            <CartesianGrid stroke="rgba(245,248,252,0.08)" horizontal={false} />
            <XAxis
              type="number"
              domain={[0, 100]}
              tick={{ fill: '#9fb3c8', fontSize: 12 }}
              axisLine={{ stroke: 'rgba(245,248,252,0.12)' }}
              tickLine={false}
              unit="%"
            />
            <YAxis
              type="category"
              dataKey="topic"
              width={175}
              tick={{ fill: '#F5F8FC', fontSize: 12, fontWeight: 600 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
            <Bar dataKey="score" radius={[0, 8, 8, 0]} barSize={20}>
              {data.map((entry) => (
                <Cell key={entry.topic} fill={getBarColor(entry.score)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}