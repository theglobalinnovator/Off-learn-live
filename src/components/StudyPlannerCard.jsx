import { useMemo, useState } from 'react'
import {
  Calendar,
  Clock,
  Play,
  RotateCcw,
  Plus,
  Trash2,
  CheckCircle2,
  FileText,
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription } from './ui/card'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { buildContentMindMap } from '../lib/mindMapBuilder'

const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]

function buildUploadPlanItems({
  uploadedMaterials = [],
  ragDocs = [],
  topicAccuracy = {},
}) {
  const items = []

  for (const mat of uploadedMaterials) {
    const ragMatch =
      ragDocs.find(
        (r) =>
          (mat.id && r.id === mat.id) ||
          (r.name && r.name.toLowerCase() === String(mat.title || '').toLowerCase())
      ) || null

    const built = buildContentMindMap({
      title: mat.title,
      course: mat.course,
      docItem: mat.raw,
      ragDoc: ragMatch,
    })

    const branches = Array.isArray(built?.branches) ? built.branches : []

    if (branches.length === 0) {
      const acc =
        typeof topicAccuracy?.[mat.title] === 'number'
          ? topicAccuracy[mat.title]
          : null
      items.push({
        id: `${mat.kind}-${mat.id}`,
        topic: mat.title,
        sourceTitle: mat.title,
        course: mat.course || 'General',
        sourceRef:
          ragMatch?.hasSelectableText === false
            ? 'Scanned / no text'
            : 'Uploaded file',
        accuracy: acc,
        minutes: 60,
        label: '1 hr target',
        cta: 'Start studying (1 hr)',
        summary: 'Review this upload in Reader or run OCR to extract section topics.',
        material: mat,
      })
      continue
    }

    for (const branch of branches.slice(0, 3)) {
      const acc =
        typeof topicAccuracy?.[branch.title] === 'number'
          ? topicAccuracy[branch.title]
          : typeof topicAccuracy?.[mat.title] === 'number'
            ? topicAccuracy[mat.title]
            : null

      const minutes = acc !== null && acc < 60 ? 90 : 60
      items.push({
        id: `${mat.kind}-${mat.id}-${branch.id}`,
        topic: branch.title,
        sourceTitle: mat.title,
        course: mat.course || 'General',
        sourceRef: branch.sourceRef || mat.title,
        accuracy: acc,
        minutes,
        label: minutes === 90 ? '1.5 hrs target' : '1 hr target',
        cta: minutes === 90 ? 'Start studying (1.5 hrs)' : 'Start studying (1 hr)',
        summary:
          branch.summary ||
          `From ${mat.title}${branch.sourceRef ? ` (${branch.sourceRef})` : ''}.`,
        material: mat,
      })
    }
  }

  items.sort((a, b) => {
    const aScore = a.accuracy ?? 101
    const bScore = b.accuracy ?? 101
    return aScore - bScore
  })

  return items.slice(0, 6).map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }))
}

export default function StudyPlannerCard({
  uploadedMaterials = [],
  ragDocs = [],
  topicAccuracy = {},
  completedTopics = {},
  examDate = '2026-12-30',
  onChangeExamDate,
  schedule = [],
  onUpdateSchedule,
  onCompleteSession,
  onStartFocusSession,
}) {
  const [dayFilter, setDayFilter] = useState('All')
  const [cadence, setCadence] = useState('Weekly')
  const [day, setDay] = useState('Monday')
  const [time, setTime] = useState('19:00')
  const [topic, setTopic] = useState('')
  const [minutes, setMinutes] = useState(60)

  const priorities = useMemo(
    () =>
      buildUploadPlanItems({
        uploadedMaterials,
        ragDocs,
        topicAccuracy,
      }),
    [uploadedMaterials, ragDocs, topicAccuracy]
  )

  const completedCount = useMemo(
    () => priorities.filter((p) => Boolean(completedTopics?.[p.topic])).length,
    [priorities, completedTopics]
  )

  const visibleSchedule = useMemo(() => {
    if (dayFilter === 'All') return schedule
    return schedule.filter((s) => s.day === dayFilter)
  }, [schedule, dayFilter])

  function handleAddBlock(e) {
    e.preventDefault()
    if (!topic.trim()) return
    const next = [
      {
        id: `blk-${Date.now()}`,
        cadence,
        day,
        time,
        topic: topic.trim(),
        minutes: Number(minutes) || 60,
        done: false,
      },
      ...schedule,
    ]
    onUpdateSchedule?.(next)
    setTopic('')
  }

  function handleToggleDone(id) {
    const target = schedule.find((s) => s.id === id)
    const next = schedule.map((s) => (s.id === id ? { ...s, done: !s.done } : s))
    onUpdateSchedule?.(next)
    if (target && !target.done) {
      onCompleteSession?.(target.topic, target.minutes || 60)
    }
  }

  function handleDeleteBlock(id) {
    onUpdateSchedule?.(schedule.filter((s) => s.id !== id))
  }

  function handleStartTopic(item) {
    if (onStartFocusSession) {
      onStartFocusSession({
        topic: item.topic,
        minutes: item.minutes,
        sourceTitle: item.sourceTitle,
        material: item.material,
      })
      return
    }
    onCompleteSession?.(item.topic, item.minutes)
  }

  return (
    <div className="min-w-0 space-y-6">
      <Card className="min-w-0 overflow-hidden p-5 sm:p-7">
        <CardHeader className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <CardTitle className="text-xl">
                  Upload-Driven Study Plan &amp; Weak Topics
                </CardTitle>
                {priorities.length > 0 && (
                  <Badge variant={completedCount > 0 ? 'green' : 'outline'}>
                    {completedCount}/{priorities.length} finished
                  </Badge>
                )}
              </div>
              <CardDescription>
                Generated from your uploaded files and notes—finished topics stay marked and can be reopened anytime to re-read.
              </CardDescription>
            </div>
            <label className="flex w-full items-center gap-2 text-xs text-muted sm:w-auto">
              <Calendar className="h-4 w-4 shrink-0 text-amber" />
              <span className="shrink-0">Exam date:</span>
              <input
                type="date"
                value={examDate}
                onChange={(e) => onChangeExamDate?.(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-navy px-3 py-1.5 text-xs text-surface sm:flex-none"
              />
            </label>
          </div>
        </CardHeader>

        {priorities.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-navy/45 p-6 text-xs text-muted">
            No uploaded documents or saved notes yet. Upload a PDF or save notes in{' '}
            <strong className="text-surface">Sources &amp; Class Pack</strong> to build your study plan from your actual coursework.
          </div>
        ) : (
          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            {priorities.map((item) => {
              const doneMeta = completedTopics?.[item.topic]
              const isDone = Boolean(doneMeta)

              return (
                <div
                  key={item.id}
                  className={`flex min-w-0 flex-col justify-between gap-4 overflow-hidden rounded-2xl border p-4 transition sm:p-5 ${
                    isDone
                      ? 'border-green/35 bg-green/10'
                      : 'border-white/10 bg-navy/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="amber">
                          Priority #{item.rank}
                          {typeof item.accuracy === 'number'
                            ? ` • ${item.accuracy}%`
                            : ''}
                        </Badge>
                        {isDone && (
                          <Badge variant="green">
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            Finished ({doneMeta.sessions}x)
                          </Badge>
                        )}
                      </div>
                      <Badge variant="outline">
                        <Clock className="mr-1 h-3 w-3" /> {item.label}
                      </Badge>
                    </div>
                    <h3 className="mt-3 break-words text-base font-bold text-surface">
                      {item.topic}
                    </h3>
                    <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-amber/90">
                      <FileText className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {item.sourceTitle}
                        {item.sourceRef ? ` • ${item.sourceRef}` : ''}
                      </span>
                    </p>
                    <p className="mt-1.5 line-clamp-2 break-words text-xs text-muted">
                      {item.summary}
                    </p>
                    {isDone && (
                      <p className="mt-1.5 text-[11px] text-green">
                        Logged {doneMeta.totalMinutes} mins • Last reviewed{' '}
                        {doneMeta.lastCompletedAt}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={isDone ? 'outline' : 'default'}
                      onClick={() => handleStartTopic(item)}
                      className="w-full justify-center sm:w-auto"
                    >
                      {isDone ? (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" /> Re-read / Study again
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" /> {item.cta}
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <Card className="min-w-0 overflow-hidden p-5 sm:p-7">
        <CardHeader className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="text-xl">Daily &amp; Weekly Study Timetable</CardTitle>
              <CardDescription>
                Build your own schedule around lectures and deadlines. Saved offline on this device.
              </CardDescription>
            </div>
            <select
              value={dayFilter}
              onChange={(e) => setDayFilter(e.target.value)}
              className="rounded-xl border border-white/15 bg-navy px-3 py-2 text-xs font-semibold text-surface"
            >
              <option value="All">All days</option>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>

        <form onSubmit={handleAddBlock} className="mb-4 grid gap-2.5 sm:grid-cols-6">
          <select
            value={cadence}
            onChange={(e) => setCadence(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-navy px-3 py-2.5 text-xs font-semibold text-surface"
          >
            <option value="Weekly">Weekly</option>
            <option value="Daily">Daily</option>
          </select>
          <select
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-navy px-3 py-2.5 text-xs font-semibold text-surface"
          >
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-navy px-3 py-2.5 text-xs text-surface"
          />
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Course / topic (e.g. GET307 Propositional Logic)"
            className="w-full rounded-xl border border-white/15 bg-navy px-3 py-2.5 text-xs text-surface sm:col-span-2"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min={15}
              max={240}
              step={15}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className="w-20 shrink-0 rounded-xl border border-white/15 bg-navy px-2.5 py-2.5 text-xs text-surface"
            />
            <Button type="submit" size="sm" className="flex-1">
              <Plus className="h-3.5 w-3.5" /> Add
            </Button>
          </div>
        </form>

        {visibleSchedule.length === 0 ? (
          <p className="text-xs text-muted">
            No study blocks scheduled yet. Add a daily or weekly slot above to build your timetable.
          </p>
        ) : (
          <div className="space-y-2.5">
            {visibleSchedule.map((blk) => (
              <div
                key={blk.id}
                className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-navy/55 px-4 py-3 text-xs"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleDone(blk.id)}
                    className="shrink-0 cursor-pointer text-muted hover:text-green"
                  >
                    <CheckCircle2
                      className={`h-4 w-4 ${blk.done ? 'text-green' : ''}`}
                    />
                  </button>
                  <div className="min-w-0">
                    <p
                      className={`break-words font-semibold ${
                        blk.done ? 'line-through text-muted' : 'text-surface'
                      }`}
                    >
                      {blk.topic}
                    </p>
                    <p className="text-[11px] text-muted">
                      {blk.cadence} • {blk.day} at {blk.time} • {blk.minutes} mins
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      onStartFocusSession?.({
                        topic: blk.topic,
                        minutes: blk.minutes || 60,
                      })
                    }
                  >
                    <Play className="h-3 w-3" /> Focus
                  </Button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBlock(blk.id)}
                    className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-coral"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}