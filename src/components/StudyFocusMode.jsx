import { useEffect, useState } from 'react'
import {
  Play,
  Pause,
  RotateCcw,
  Plus,
  CheckCircle2,
  LogOut,
  Bot,
  StickyNote,
  BookOpen,
  AlertCircle,
  FileText,
  Eye,
} from 'lucide-react'
import { Badge } from './ui/badge'
import { Button } from './ui/button'

function formatTimer(totalSeconds) {
  const safe = Math.max(0, totalSeconds)
  const hrs = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function StudyFocusMode({
  open,
  topic,
  plannedMinutes = 60,
  accuracy = null,
  mistakes = [],
  excerpts = [],
  matchingDocs = [],
  onExit,
  onCompleteSession,
  onAskAi,
  onOpenMaterial,
}) {
  const initialSeconds = Math.max(1, plannedMinutes) * 60
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds)
  const [running, setRunning] = useState(true)
  const [notes, setNotes] = useState('')
  const [selectedMistakeAnswers, setSelectedMistakeAnswers] = useState({})

  const notesKey = `offlearn_study_notes_${topic || 'session'}`

  useEffect(() => {
    if (!open) return
    setSecondsLeft(Math.max(1, plannedMinutes) * 60)
    setRunning(true)
    setSelectedMistakeAnswers({})
    try {
      setNotes(localStorage.getItem(notesKey) || '')
    } catch {
      setNotes('')
    }
  }, [open, plannedMinutes, notesKey])

  useEffect(() => {
    if (!open || !running) return
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(id)
  }, [open, running])

  useEffect(() => {
    if (!open) return
    try {
      localStorage.setItem(notesKey, notes)
    } catch {
      // Ignore storage quota errors
    }
  }, [open, notes, notesKey])

  if (!open) return null

  const elapsedMinutes = Math.max(
    1,
    Math.round((initialSeconds - secondsLeft) / 60) || plannedMinutes
  )

  function handleDone() {
    onCompleteSession?.(topic, elapsedMinutes)
    onExit?.()
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-navy text-surface">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-4 lg:px-10">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="amber">Focus Study Mode</Badge>
          {typeof accuracy === 'number' && (
            <Badge variant={accuracy < 60 ? 'coral' : 'green'}>
              Topic accuracy: {accuracy}%
            </Badge>
          )}
          <span className="text-xs text-muted">
            Distraction-free session • No CBT sidebar
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onAskAi && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                onAskAi(
                  `Study Session: ${topic}`,
                  `Help me study "${topic}". Break down core concepts, governing formulas, worked steps, and common exam traps.`
                )
              }
            >
              <Bot className="h-3.5 w-3.5" /> Ask AI
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" onClick={onExit}>
            <LogOut className="h-3.5 w-3.5" /> Exit
          </Button>
        </div>
      </div>

      {/* Two-Column Study Workspace */}
      <div className="mx-auto grid w-full max-w-[1440px] min-h-0 flex-1 gap-6 overflow-y-auto px-6 py-8 lg:grid-cols-12 lg:px-10">
        {/* Left Column: Timer + Scratchpad */}
        <div className="flex flex-col gap-6 lg:col-span-6">
          <div className="rounded-3xl border border-amber/30 bg-navy-soft/80 p-7 text-center shadow-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber">
              Active Topic
            </p>
            <h1 className="mt-2 text-2xl font-bold text-surface sm:text-3xl">
              {topic || 'Focused Study Session'}
            </h1>
            <p className="mt-1.5 text-xs text-muted">
              Planned: {plannedMinutes} mins • Auto-saved scratchpad below
            </p>

            <div className="mt-7 font-display text-5xl font-bold tracking-tight text-amber sm:text-6xl">
              {formatTimer(secondsLeft)}
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
              <Button
                type="button"
                size="md"
                variant="outline"
                onClick={() => setRunning((r) => !r)}
              >
                {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {running ? 'Pause' : 'Resume'}
              </Button>

              <Button
                type="button"
                size="md"
                variant="outline"
                onClick={() => setSecondsLeft((s) => s + 15 * 60)}
              >
                <Plus className="h-4 w-4" /> 15m
              </Button>

              <Button
                type="button"
                size="md"
                variant="outline"
                onClick={() => {
                  setRunning(false)
                  setSecondsLeft(initialSeconds)
                }}
              >
                <RotateCcw className="h-4 w-4" /> Reset
              </Button>

              <Button type="button" size="md" onClick={handleDone}>
                <CheckCircle2 className="h-4 w-4" /> Done &amp; Log
              </Button>
            </div>
          </div>

          <div className="flex flex-1 flex-col rounded-2xl border border-white/10 bg-navy-soft/60 p-5">
            <label className="mb-2 flex items-center gap-2 text-xs font-semibold text-surface">
              <StickyNote className="h-4 w-4 text-amber" />
              Session Scratchpad (saved locally)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Jot derivations, definitions, or questions to check after the timer..."
              className="min-h-[200px] flex-1 w-full rounded-xl border border-white/15 bg-navy px-4 py-3 text-sm text-surface focus:border-amber/50 focus:outline-none"
            />
          </div>
        </div>

        {/* Right Column: Topic Brief, Missed Questions, Uploaded Notes & Excerpts */}
        <div className="space-y-6 lg:col-span-6">
          {/* Grounded Excerpts from Uploaded Docs/Notes */}
          <div className="rounded-2xl border border-white/10 bg-navy-soft/70 p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-surface">
                <BookOpen className="h-4 w-4 text-amber" />
                Grounded Excerpts &amp; Notes
              </h2>
              <Badge variant={excerpts.length ? 'green' : 'outline'}>
                {excerpts.length} matched
              </Badge>
            </div>

            {excerpts.length === 0 ? (
              <p className="text-xs text-muted">
                No matching excerpts found in your uploaded files for &ldquo;{topic}&rdquo; yet. Upload a PDF or save a note in Sources &amp; Class Pack to anchor this session.
              </p>
            ) : (
              <div className="space-y-3">
                {excerpts.map((ex, idx) => (
                  <div
                    key={`${ex.source || 'src'}-${idx}`}
                    className="rounded-xl border border-white/10 bg-navy/65 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-amber">
                        {ex.source || 'Uploaded material'}
                      </span>
                      {onAskAi && (
                        <button
                          type="button"
                          onClick={() =>
                            onAskAi(
                              `${topic} — ${ex.source || 'Excerpt'}`,
                              ex.text
                            )
                          }
                          className="cursor-pointer rounded px-2 py-0.5 text-[11px] font-semibold text-amber hover:bg-amber/15"
                        >
                          Ask AI
                        </button>
                      )}
                    </div>
                    <p className="mt-1.5 leading-relaxed text-surface/90">
                      {ex.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Matching Files & Notes */}
          <div className="rounded-2xl border border-white/10 bg-navy-soft/70 p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-surface">
              <FileText className="h-4 w-4 text-amber" />
              Related Files &amp; Saved Notes
            </h2>

            {matchingDocs.length === 0 ? (
              <p className="text-xs text-muted">
                No files or notes matched this topic directly.
              </p>
            ) : (
              <div className="space-y-2.5">
                {matchingDocs.map((item) => (
                  <div
                    key={`${item.kind}-${item.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-navy/60 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-surface">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-muted">{item.course}</p>
                    </div>
                    {onOpenMaterial && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onOpenMaterial(item)}
                      >
                        <Eye className="h-3.5 w-3.5" /> Open
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Missed CBT Questions for This Topic */}
          <div className="rounded-2xl border border-white/10 bg-navy-soft/70 p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-surface">
                <AlertCircle className="h-4 w-4 text-coral" />
                Missed Questions to Drill
              </h2>
              <Badge variant={mistakes.length ? 'coral' : 'outline'}>
                {mistakes.length} logged
              </Badge>
            </div>

            {mistakes.length === 0 ? (
              <p className="text-xs text-muted">
                No logged CBT mistakes for this topic yet.
              </p>
            ) : (
              <div className="space-y-3">
                {mistakes.map((m) => {
                  const picked = selectedMistakeAnswers[m.id]
                  const hasAnswerKey =
                    Array.isArray(m.options) &&
                    m.options.length > 0 &&
                    typeof m.answerIndex === 'number'
                  const isCorrect = hasAnswerKey && picked === m.answerIndex

                  return (
                    <div
                      key={m.id}
                      className="rounded-xl border border-coral/25 bg-navy/65 p-3.5 text-xs"
                    >
                      <p className="font-semibold text-surface">{m.prompt}</p>
                      {Array.isArray(m.options) && m.options.length > 0 && (
                        <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                          {m.options.map((opt, optIdx) => (
                            <button
                              key={`${m.id}-${optIdx}`}
                              type="button"
                              onClick={() =>
                                setSelectedMistakeAnswers((prev) => ({
                                  ...prev,
                                  [m.id]: optIdx,
                                }))
                              }
                              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-left font-medium ${
                                picked === optIdx
                                  ? 'border-amber bg-amber/15 text-amber'
                                  : 'border-white/10 bg-navy/80 text-surface/85'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}
                      {picked !== undefined && hasAnswerKey && (
                        <p
                          className={`mt-2 text-[11px] font-semibold ${
                            isCorrect ? 'text-green' : 'text-coral'
                          }`}
                        >
                          {isCorrect
                            ? 'Correct recall!'
                            : `Answer key: ${m.options[m.answerIndex]}`}
                        </p>
                      )}
                      {m.savedExplanation && (
                        <p className="mt-1.5 text-[11px] text-muted">
                          {m.savedExplanation}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}