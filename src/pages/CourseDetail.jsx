import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Bot, BookOpenCheck, FileText, StickyNote, Eye } from 'lucide-react'
import { DEFAULT_COURSES, loadUserStats, saveUserStats } from '../lib/storage'
import { listUserDocuments, saveUserDocument } from '../lib/docStorage'
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import LocalAiModal from '../components/LocalAiModal'
import ResourceViewerModal from '../components/ResourceViewerModal'

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function toCurrentDoc(item) {
  if (!item) return null
  if (item.kind === 'note') {
    return {
      id: item.id,
      name: item.title || 'Note.txt',
      type: 'text/plain',
      text: item.body || '',
    }
  }
  const blob =
    item.buffer instanceof ArrayBuffer
      ? new Blob([item.buffer], { type: item.type || 'application/pdf' })
      : null
  return {
    id: item.id,
    name: item.name || item.title || 'document.pdf',
    type: item.type || 'application/pdf',
    size: item.size || 0,
    blob,
    text: item.textPreview || '',
  }
}

export default function CourseDetail({ session }) {
  const { courseId } = useParams()
  const username = session?.username || 'guest'

  const course = useMemo(
    () => DEFAULT_COURSES.find((c) => c.id === courseId) || DEFAULT_COURSES[0],
    [courseId]
  )

  const [stats, setStats] = useState(() => loadUserStats(username))
  const [courseDocs, setCourseDocs] = useState([])
  const [viewerItem, setViewerItem] = useState(null)

  const [aiOpen, setAiOpen] = useState(false)
  const [aiContext, setAiContext] = useState({
    title: '',
    fallback: '',
    activeDocId: '',
    currentDoc: null,
  })

  useEffect(() => {
    let active = true
    listUserDocuments(username).then((rows) => {
      if (active) setCourseDocs(rows)
    })
    return () => {
      active = false
    }
  }, [username])

  const matchingDocs = useMemo(
    () =>
      courseDocs.filter(
        (d) => !d.course || d.course === 'General' || d.course === course.title
      ),
    [courseDocs, course.title]
  )

  const matchingNotes = useMemo(
    () =>
      (stats.sources || []).filter(
        (s) => !s.course || s.course === 'General' || s.course === course.title
      ),
    [stats.sources, course.title]
  )

  function openAiFor(title, fallback, docItem = null) {
    const currentDoc = toCurrentDoc(docItem)
    setAiContext({
      title,
      fallback,
      activeDocId: currentDoc?.id || '',
      currentDoc,
    })
    setAiOpen(true)
  }

  async function handleToggleReviewed(target) {
    if (target.kind === 'doc') {
      const nextReviewed = !target.reviewed
      const updated = { ...target, reviewed: nextReviewed }
      delete updated.kind
      const nextDocs = await saveUserDocument(username, updated)
      setCourseDocs(nextDocs)
      setViewerItem((prev) => (prev?.id === target.id ? { ...prev, reviewed: nextReviewed } : prev))
      return
    }

    setStats((prev) => {
      const nextSources = (prev.sources || []).map((s) =>
        s.id === target.id ? { ...s, reviewed: !s.reviewed } : s
      )
      const nextStats = { ...prev, sources: nextSources }
      saveUserStats(username, nextStats)
      return nextStats
    })
    setViewerItem((prev) => (prev?.id === target.id ? { ...prev, reviewed: !prev.reviewed } : prev))
  }

  return (
    <div className="mx-auto w-full max-w-[1360px] px-6 py-10 lg:px-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/dashboard/courses"
          className="inline-flex items-center gap-2 text-sm font-semibold text-amber hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Courses
        </Link>

        <Button
          type="button"
          onClick={() =>
            openAiFor(
              course.title,
              course.topics[0]?.questions[0]?.savedExplanation || ''
            )
          }
        >
          <Bot className="h-4 w-4" /> Ask AI
        </Button>
      </div>

      <Card className="mb-8 p-7">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="amber">Detailed Walkthroughs</Badge>
            <Badge variant="green">Saved offline</Badge>
          </div>
          <CardTitle className="mt-2 text-3xl">{course.title}</CardTitle>
          <CardDescription>
            Full topic breakdown, answer keys, pre-saved explanations, and your offline notes/files.
          </CardDescription>
        </CardHeader>
      </Card>

      <div className="space-y-8">
        {course.topics.map((topic) => (
          <section key={topic.id} className="space-y-4">
            <h2 className="text-xl font-bold text-surface">{topic.title}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {topic.questions.map((q, idx) => (
                <Card key={q.id} className="flex flex-col justify-between p-6">
                  <div>
                    <p className="text-xs font-semibold text-amber">
                      Question {idx + 1} • Answer: {q.options[q.answerIndex]}
                    </p>
                    <h3 className="mt-1.5 text-base font-bold text-surface">
                      {q.prompt}
                    </h3>
                    <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-green/25 bg-green/10 p-3.5 text-xs leading-relaxed text-surface/90">
                      <BookOpenCheck className="mt-0.5 h-4 w-4 shrink-0 text-green" />
                      <span>
                        <strong>Saved explanation:</strong> {q.savedExplanation}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 pt-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openAiFor(q.prompt, q.savedExplanation)}
                    >
                      <Bot className="h-3.5 w-3.5" /> Ask AI about this
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        ))}
      </div>

      <Card className="mt-10 p-7">
        <CardHeader className="mb-4">
          <CardTitle className="text-xl">Saved Notes &amp; Uploaded Docs (Offline)</CardTitle>
          <CardDescription>
            Open any note or file offline, download binary copies, or mark them reviewed.
          </CardDescription>
        </CardHeader>

        {matchingDocs.length === 0 && matchingNotes.length === 0 ? (
          <p className="text-xs text-muted">
            No saved notes or uploaded documents for this course yet. Add them under{' '}
            <Link to="/dashboard/sources" className="font-semibold text-amber hover:underline">
              Sources &amp; Class Pack
            </Link>
            .
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {matchingDocs.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setViewerItem({ ...d, kind: 'doc' })}
                className="cursor-pointer rounded-2xl border border-amber/25 bg-navy/60 p-4 text-left text-xs transition hover:border-amber/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-1.5 font-bold text-surface">
                    <FileText className="h-4 w-4 shrink-0 text-amber" />
                    <span className="truncate">{d.name}</span>
                  </p>
                  <Eye className="h-4 w-4 shrink-0 text-muted" />
                </div>
                <p className="mt-1 text-muted">
                  {d.course || 'General'} • {formatBytes(d.size)}
                  {d.reviewed ? ' • Reviewed' : ''}
                </p>
                {d.textPreview && (
                  <p className="mt-2 line-clamp-3 text-surface/85">{d.textPreview}</p>
                )}
              </button>
            ))}

            {matchingNotes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setViewerItem({ ...n, kind: 'note' })}
                className="cursor-pointer rounded-2xl border border-white/10 bg-navy/55 p-4 text-left text-xs transition hover:border-white/25"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-1.5 font-bold text-surface">
                    <StickyNote className="h-4 w-4 shrink-0 text-green" />
                    <span className="truncate">{n.title}</span>
                  </p>
                  <Eye className="h-4 w-4 shrink-0 text-muted" />
                </div>
                <p className="mt-1.5 line-clamp-3 text-muted">{n.body}</p>
              </button>
            ))}
          </div>
        )}
      </Card>

      <ResourceViewerModal
        item={viewerItem}
        onClose={() => setViewerItem(null)}
        onToggleReviewed={handleToggleReviewed}
        onAskAi={(docTitle, contextPrompt) => {
          const active = viewerItem
          setViewerItem(null)
          openAiFor(docTitle, contextPrompt, active)
        }}
      />

      <LocalAiModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        contextTitle={aiContext.title}
        activeDocId={aiContext.activeDocId}
        currentDoc={aiContext.currentDoc}
        fallbackText={aiContext.fallback}
      />
    </div>
  )
}