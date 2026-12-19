import { useEffect, useMemo, useState } from 'react'
import {
  Timer,
  X,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  BookOpenCheck,
  Bot,
  Flag,
} from 'lucide-react'
import { Button } from './ui/button'
import { Badge } from './ui/badge'

export default function CbtFocusMode({
  open,
  course,
  durationSeconds = 180,
  onExit,
  onSubmitAttempt,
  onAskAi,
}) {
  const questions = useMemo(
    () =>
      (course?.topics || []).flatMap((t) =>
        (t.questions || []).map((q) => ({
          ...q,
          topicTitle: t.title,
          topicId: t.id,
        }))
      ),
    [course]
  )

  const [currentIdx, setCurrentIdx] = useState(0)
  const [answers, setAnswers] = useState({})
  const [flagged, setFlagged] = useState({})
  const [secondsLeft, setSecondsLeft] = useState(durationSeconds)
  const [submitted, setSubmitted] = useState(false)
  const [resultSummary, setResultSummary] = useState(null)

  useEffect(() => {
    if (!open) return
    setCurrentIdx(0)
    setAnswers({})
    setFlagged({})
    setSecondsLeft(durationSeconds)
    setSubmitted(false)
    setResultSummary(null)

    try {
      if (document.fullscreenElement == null && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {})
      }
    } catch {
      // Ignore fullscreen restrictions
    }
  }, [open, course?.id, durationSeconds])

  useEffect(() => {
    if (!open || submitted || questions.length === 0) return undefined
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          handleSubmit()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  })

  if (!open) return null

  const activeQ = questions[currentIdx] || null
  const answeredCount = Object.keys(answers).length
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const secs = String(secondsLeft % 60).padStart(2, '0')

  function handleExit() {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {})
      }
    } catch {
      // Ignore fullscreen errors
    }
    onExit?.()
  }

  function handleSubmit() {
    if (submitted || questions.length === 0) return
    let correct = 0
    for (const q of questions) {
      if (answers[q.id] === q.answerIndex) correct += 1
    }
    const total = Math.max(1, questions.length)
    const percent = Math.round((correct / total) * 100)
    const summary = {
      courseTitle: course?.title || 'Course',
      correct,
      total: questions.length,
      percent,
    }
    setResultSummary(summary)
    setSubmitted(true)
    onSubmitAttempt?.({
      questions,
      answers,
      correct,
      total: questions.length,
      percent,
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-navy text-surface">
      {/* Distraction-free exam header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-navy-soft/95 px-6 py-4 lg:px-10">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <Badge variant="amber">Focus CBT</Badge>
            <span className="truncate text-sm font-bold text-surface">
              {course?.title || 'Timed CBT'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Answered {answeredCount}/{questions.length} • No external navigation
          </p>
        </div>

        <div className="flex items-center gap-3">
          {questions.length > 0 && (
            <Badge variant={secondsLeft <= 30 ? 'coral' : 'amber'}>
              <Timer className="h-3.5 w-3.5" /> {mins}:{secs}
            </Badge>
          )}
          {!submitted && questions.length > 0 && (
            <Button type="button" size="sm" onClick={handleSubmit}>
              Submit test
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" onClick={handleExit}>
            <X className="h-4 w-4" /> Exit full screen
          </Button>
        </div>
      </header>

      {/* Main exam body */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between gap-6 overflow-y-auto px-6 py-8">
        {submitted && resultSummary ? (
          <div className="space-y-6 rounded-3xl border border-green/35 bg-navy-soft/85 p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <Badge variant="green">Completed</Badge>
                <h2 className="mt-2 text-3xl font-bold text-surface">
                  {resultSummary.percent}% ({resultSummary.correct}/{resultSummary.total})
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Score, streak, and topic accuracy have been saved to your dashboard.
                </p>
              </div>
              <Button type="button" size="lg" onClick={handleExit}>
                Return to Dashboard
              </Button>
            </div>

            <div className="space-y-4">
              {questions.map((q, idx) => {
                const picked = answers[q.id]
                const isRight = picked === q.answerIndex
                return (
                  <div
                    key={q.id}
                    className="rounded-2xl border border-white/10 bg-navy/70 p-5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-amber">{q.topicTitle}</span>
                      <Badge variant={isRight ? 'green' : 'coral'}>
                        {isRight ? 'Correct' : 'Review'}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-surface">
                      {idx + 1}. {q.prompt}
                    </p>
                    <p className="mt-2 text-muted">
                      Your answer:{' '}
                      <strong className="text-surface">
                        {picked !== undefined ? q.options?.[picked] : 'Unanswered'}
                      </strong>{' '}
                      • Correct:{' '}
                      <strong className="text-green">{q.options?.[q.answerIndex]}</strong>
                    </p>
                    {q.savedExplanation && (
                      <div className="mt-3 flex items-start gap-2 rounded-xl border border-white/10 bg-navy-soft/70 p-3 text-surface/90">
                        <BookOpenCheck className="mt-0.5 h-4 w-4 shrink-0 text-green" />
                        <span>{q.savedExplanation}</span>
                      </div>
                    )}
                    <div className="mt-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onAskAi?.(q.prompt, q.savedExplanation, q.topicId, q.id)}
                      >
                        <Bot className="h-3.5 w-3.5" /> Ask AI about this
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ) : activeQ ? (
          <div className="space-y-6">
            {/* Question jump strip */}
            <div className="flex flex-wrap gap-2">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIdx
                const isAnswered = answers[q.id] !== undefined
                const isFlagged = Boolean(flagged[q.id])
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`relative h-9 w-9 cursor-pointer rounded-xl border text-xs font-bold transition ${
                      isCurrent
                        ? 'border-amber bg-amber text-navy'
                        : isAnswered
                          ? 'border-green/50 bg-green/15 text-green'
                          : 'border-white/15 bg-navy-soft text-muted hover:text-surface'
                    }`}
                  >
                    {idx + 1}
                    {isFlagged && (
                      <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-coral" />
                    )}
                  </button>
                )
              })}
            </div>

            <div className="rounded-3xl border border-white/10 bg-navy-soft/85 p-7 lg:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-amber">
                  {activeQ.topicTitle} • Question {currentIdx + 1} of {questions.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setFlagged((prev) => ({ ...prev, [activeQ.id]: !prev[activeQ.id] }))
                  }
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    flagged[activeQ.id]
                      ? 'border-coral bg-coral/15 text-coral'
                      : 'border-white/15 text-muted hover:text-surface'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {flagged[activeQ.id] ? 'Flagged' : 'Flag for review'}
                </button>
              </div>

              <h2 className="mt-4 text-xl font-bold leading-snug text-surface lg:text-2xl">
                {activeQ.prompt}
              </h2>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {(activeQ.options || []).map((opt, idx) => {
                  const selected = answers[activeQ.id] === idx
                  return (
                    <button
                      key={`${activeQ.id}-${opt}`}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [activeQ.id]: idx }))
                      }
                      className={`flex cursor-pointer items-center justify-between rounded-2xl border px-5 py-4 text-left text-sm font-semibold transition ${
                        selected
                          ? 'border-amber bg-amber/15 text-amber'
                          : 'border-white/10 bg-navy/70 text-surface/90 hover:border-white/25'
                      }`}
                    >
                      <span>{opt}</span>
                      {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-amber" />}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-white/15 bg-navy-soft/60 p-10 text-center">
            <p className="text-base font-bold text-surface">No CBT questions yet</p>
            <p className="max-w-md text-xs text-muted">
              Create your own CBT from the Timed CBT section before launching focus mode.
            </p>
            <Button type="button" size="sm" onClick={handleExit}>
              Back to Dashboard
            </Button>
          </div>
        )}

        {/* Bottom navigation bar */}
        {!submitted && questions.length > 0 && (
          <div className="flex items-center justify-between border-t border-white/10 pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </Button>

            {currentIdx < questions.length - 1 ? (
              <Button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
              >
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button type="button" onClick={handleSubmit}>
                Finish &amp; submit CBT
              </Button>
            )}
          </div>
        )}
      </main>
    </div>
  )
}