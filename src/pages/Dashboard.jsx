import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Flame,
  Award,
  BarChart3,
  Timer,
  FolderPlus,
  Send,
  Calendar,
  WifiOff,
  Bot,
  ArrowUpRight,
  Upload,
  FileText,
  Trash2,
  Eye,
  Search,
  MessageSquareReply,
  PenLine,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Layers,
  Plus,
  Sparkles,
  Copy,
  Check,
  Link2,
  X,
} from 'lucide-react'
import DashboardSidebar from '../components/DashboardSidebar'
import TopicAnalyticsChart from '../components/TopicAnalyticsChart'
import LeaderboardCard from '../components/LeaderboardCard'
import StudyPlannerCard from '../components/StudyPlannerCard'
import StreaksBadgesSection from '../components/StreaksBadgesSection'
import ClassroomSpacesCard from '../components/ClassroomSpacesCard'
import SubscriptionSection from '../components/SubscriptionSection'
import BoardExplainerPage from '../components/BoardExplainerPage'
import StudyFocusMode from '../components/StudyFocusMode'
import CbtFocusMode from '../components/CbtFocusMode'
import LocalAiModal from '../components/LocalAiModal'
import ResourceViewerModal from '../components/ResourceViewerModal'
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import useOnlineStatus from '../hooks/useOnlineStatus'
import {
  DEFAULT_COURSES,
  computeBadges,
  loadUserStats,
  saveUserStats,
} from '../lib/storage'
import {
  deleteUserDocument,
  listUserDocuments,
  saveUserDocument,
} from '../lib/docStorage'
import * as docStore from '../lib/docStore'
import {
  chunkToText,
  matchDocsForCourse,
  buildDynamicWrittenPrompts,
} from '../lib/docQuizHelpers'
import {
  generateShareCode,
  decodeCbtPayload,
  buildCbtShareUrl,
  saveSharedCbtLocally,
  lookupSharedCbtLocally,
} from '../lib/cbtShare'
import { isSupabaseEnabled } from '../lib/supabase'
import {
  publishSharedCbt,
  fetchSharedCbtByCode,
  upsertClassroom,
  syncMemberToClassroom,
} from '../lib/classroomSync'

const WRITTEN_PROMPTS = [
  {
    id: 'w-1',
    course: 'Circuit Theory',
    topic: 'KCL & Nodal Analysis',
    prompt: 'State Kirchhoff’s Current Law and explain why it holds in steady-state circuits.',
    keywords: ['current', 'algebraic sum', 'zero', 'charge', 'node'],
    modelAnswer:
      'The algebraic sum of currents entering and leaving a node is zero because electric charge cannot accumulate at a steady-state node.',
  },
  {
    id: 'w-2',
    course: 'Thermodynamics',
    topic: 'First Law',
    prompt: 'Write the sign convention for heat and work in dU = Q - W and briefly explain each term.',
    keywords: ['internal energy', 'heat', 'work', 'system', 'conserved'],
    modelAnswer:
      'Change in internal energy equals heat added to the system minus work done by the system.',
  },
]

const CBT_TIME_OPTIONS = [
  { label: '3 mins (180s)', seconds: 180 },
  { label: '5 mins', seconds: 5 * 60 },
  { label: '10 mins', seconds: 10 * 60 },
  { label: '15 mins', seconds: 15 * 60 },
  { label: '30 mins', seconds: 30 * 60 },
  { label: '45 mins', seconds: 45 * 60 },
  { label: '60 mins', seconds: 60 * 60 },
]

function createDraftQuestions(count = 3) {
  const safeCount = Math.max(1, Math.min(30, Number(count) || 1))
  return Array.from({ length: safeCount }, (_, idx) => ({
    id: `cq-${idx + 1}`,
    prompt: '',
    options: ['', '', '', ''],
    answerIndex: 0,
    savedExplanation: '',
  }))
}

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function getLocalDayKey(offsetDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function applyDailyStreak(prev) {
  const today = getLocalDayKey(0)
  const yesterday = getLocalDayKey(-1)
  const lastDay = prev.lastStudyDate

  let nextStreak = prev.streakDays || 0
  if (!lastDay || lastDay === today) {
    nextStreak = Math.max(1, nextStreak)
  } else if (lastDay === yesterday) {
    nextStreak = Math.max(1, nextStreak) + 1
  } else {
    nextStreak = 1
  }

  return {
    ...prev,
    lastStudyDate: today,
    streakDays: nextStreak,
    bestStreak: Math.max(prev.bestStreak || 0, nextStreak),
  }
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

function scoreWrittenDraft(draft, keywords = []) {
  const clean = (draft || '').trim().toLowerCase()
  if (!clean) return { score: 0, matched: [] }
  const matched = keywords.filter((kw) => clean.includes(kw.toLowerCase()))
  const ratio = keywords.length ? matched.length / keywords.length : 0
  const lengthBonus = clean.length >= 35 ? 0.15 : 0
  const score = Math.min(100, Math.round((ratio * 0.85 + lengthBonus) * 100))
  return { score, matched }
}

function buildLocalQuestionsFromText(sourceText, topic, count) {
  const sentences = String(sourceText || '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 35 && s.length <= 220)

  const candidates = sentences.slice(0, count)
  if (!candidates.length) return []

  return candidates.map((sentence, idx) => {
    const words = sentence
      .replace(/[^a-zA-Z0-9\s-]/g, '')
      .split(/\s+/)
      .filter((w) => w.length >= 5)
    const targetWord = words[Math.floor(words.length / 2)] || topic || 'key concept'
    const maskedPrompt = sentence.replace(
      new RegExp(`\\b${targetWord}\\b`, 'i'),
      '________'
    )
    const distractors = [
      'None of the above',
      'Insufficient data in source',
      'Inverse of the stated condition',
    ]
    const options = [targetWord, ...distractors].slice(0, 4)
    return {
      id: `ai-q-${Date.now()}-${idx + 1}`,
      prompt:
        maskedPrompt === sentence
          ? `Based on "${topic}", which term fits: ${sentence}`
          : maskedPrompt,
      options,
      answerIndex: 0,
      savedExplanation: `Extracted from source: ${sentence}`,
    }
  })
}

async function clearRagStoreSafe() {
  if (typeof docStore.clearStoredDocuments === 'function') {
    await docStore.clearStoredDocuments()
    return
  }
  if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
    const dbs = await indexedDB.databases()
    for (const info of dbs) {
      if (info?.name && /doc|rag|offlearn/i.test(info.name)) {
        indexedDB.deleteDatabase(info.name)
      }
    }
  }
}

export default function Dashboard({
  session,
  onLogout,
  onUpdateSession,
  section = 'overview',
}) {
  const isOnline = useOnlineStatus()
  const username = session?.username || 'guest'

  const [collapsed, setCollapsed] = useState(false)
  const [stats, setStats] = useState(() => loadUserStats(username))
  const [docs, setDocs] = useState([])
  const [ragDocs, setRagDocs] = useState([])
  const [sampleBanksOpen, setSampleBanksOpen] = useState(false)

  const [editingAccount, setEditingAccount] = useState(false)
  const [accountSavedMsg, setAccountSavedMsg] = useState('')
  const [accountDraft, setAccountDraft] = useState(() => ({
    name: session?.name || '',
    username: session?.username || '',
    level: session?.level || '300L',
    role: session?.role || 'Student',
  }))

  const [activeCustomCbtId, setActiveCustomCbtId] = useState(null)
  const [cbtDurationSeconds, setCbtDurationSeconds] = useState(CBT_TIME_OPTIONS[0].seconds)

  const [aiLaunchOpen, setAiLaunchOpen] = useState(false)
  const [aiLaunchSourceKey, setAiLaunchSourceKey] = useState('')
  const [aiLaunchName, setAiLaunchName] = useState('')
  const [aiLaunchCourseTag, setAiLaunchCourseTag] = useState('')
  const [aiLaunchCount, setAiLaunchCount] = useState(10)
  const [aiLaunchDurationSeconds, setAiLaunchDurationSeconds] = useState(10 * 60)
  const [aiGeneratingCbt, setAiGeneratingCbt] = useState(false)

  const [cbtBuilderOpen, setCbtBuilderOpen] = useState(false)
  const [cbtTitle, setCbtTitle] = useState('')
  const [cbtTopic, setCbtTopic] = useState('')
  const [cbtQuestionCount, setCbtQuestionCount] = useState(3)
  const [cbtDraftQuestions, setCbtDraftQuestions] = useState(() => createDraftQuestions(3))
  const [cbtBuilderMsg, setCbtBuilderMsg] = useState('')
  const [importCodeOrLink, setImportCodeOrLink] = useState('')
  const [copiedKey, setCopiedKey] = useState('')

  const [answers] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(CBT_TIME_OPTIONS[0].seconds)
  const [cbtActive, setCbtActive] = useState(false)
  const [cbtFocusOpen, setCbtFocusOpen] = useState(false)

  const [studyFocus, setStudyFocus] = useState({
    open: false,
    topic: '',
    minutes: 60,
    sourceTitle: '',
    material: null,
  })

  const [writtenDrafts, setWrittenDrafts] = useState({})
  const [writtenResults, setWrittenResults] = useState({})

  const [remediationActive, setRemediationActive] = useState(false)
  const [remediationAnswers, setRemediationAnswers] = useState({})
  const [remediationSubmitted, setRemediationSubmitted] = useState(false)

  const [aiOpen, setAiOpen] = useState(false)
  const [aiContext, setAiContext] = useState({
    title: '',
    fallback: '',
    topicId: 'ollama-cached',
    questionId: '',
    activeDocId: '',
    currentDoc: null,
  })

  const [viewerItem, setViewerItem] = useState(null)

  const [noteTitle, setNoteTitle] = useState('')
  const [noteCourse, setNoteCourse] = useState('General')
  const [noteBody, setNoteBody] = useState('')
  const [docCourse, setDocCourse] = useState('General')
  const [classCode, setClassCode] = useState('')
  const [packMsg, setPackMsg] = useState('')
  const [resourceQuery, setResourceQuery] = useState('')
  const [onlyUnreviewed, setOnlyUnreviewed] = useState(false)

  const [questionDraft, setQuestionDraft] = useState('')
  const [replyDrafts, setReplyDrafts] = useState({})
  const [replyingToId, setReplyingToId] = useState(null)
  const channelRef = useRef(null)

  function handleJoinClassroom(room) {
    setStats((prev) => {
      const existing = prev.classrooms || []
      if (existing.some((r) => r.code === room.code)) return prev
      return { ...prev, classrooms: [room, ...existing] }
    })
    if (isOnline && isSupabaseEnabled()) {
      upsertClassroom({
        code: room.code,
        name: room.title || room.code,
        username,
      })
        .then(() =>
          syncMemberToClassroom({
            roomCode: room.code,
            session,
            stats,
          })
        )
        .catch(() => {})
    }
  }

  useEffect(() => {
    setAccountDraft({
      name: session?.name || '',
      username: session?.username || '',
      level: session?.level || '300L',
      role: session?.role || 'Student',
    })
  }, [session?.name, session?.username, session?.level, session?.role])

  useEffect(() => {
    saveUserStats(username, stats)
  }, [username, stats])

  useEffect(() => {
    if (!cbtActive && !cbtFocusOpen) {
      setSecondsLeft(cbtDurationSeconds)
    }
  }, [cbtDurationSeconds, cbtActive, cbtFocusOpen])

  useEffect(() => {
    let active = true
    listUserDocuments(username).then((rows) => {
      if (active) setDocs(rows)
    })
    return () => {
      active = false
    }
  }, [username])

  useEffect(() => {
    let active = true
    const loadRag =
      typeof docStore.listStoredDocuments === 'function'
        ? docStore.listStoredDocuments()
        : Promise.resolve([])
    loadRag
      .then((rows) => {
        if (active) setRagDocs(Array.isArray(rows) ? rows : [])
      })
      .catch(() => {
        if (active) setRagDocs([])
      })
    return () => {
      active = false
    }
  }, [docs.length, aiOpen])

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined
    const ch = new BroadcastChannel('offlearn_qa')
    channelRef.current = ch

    ch.onmessage = (event) => {
      const msg = event.data
      if (!msg?.type) return

      if (msg.type === 'sync_question' && msg.item) {
        setStats((prev) => {
          const exists = (prev.outbox || []).some((q) => q.id === msg.item.id)
          if (exists) {
            return {
              ...prev,
              outbox: prev.outbox.map((q) => (q.id === msg.item.id ? msg.item : q)),
            }
          }
          return { ...prev, outbox: [msg.item, ...(prev.outbox || [])] }
        })
      }

      if (msg.type === 'add_reply' && msg.questionId && msg.reply) {
        setStats((prev) => ({
          ...prev,
          outbox: (prev.outbox || []).map((q) =>
            q.id === msg.questionId
              ? {
                  ...q,
                  status: 'Answered',
                  replies: [...(q.replies || []), msg.reply],
                }
              : q
          ),
        }))
      }
    }

    return () => {
      ch.close()
      channelRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!cbtActive || submitted || cbtFocusOpen) return
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          finishCbt()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  })

  function handleSaveAccount(e) {
    e.preventDefault()
    const cleanName = accountDraft.name.trim()
    const cleanUsername = accountDraft.username.trim() || session?.username || 'guest'
    const nextSession = {
      ...(session || {}),
      name: cleanName,
      username: cleanUsername,
      level: accountDraft.level.trim() || '300L',
      role: accountDraft.role.trim() || 'Student',
    }
    onUpdateSession?.(nextSession)
    setEditingAccount(false)
    setAccountSavedMsg('Account details saved locally.')
  }

  function logStudySession(topic, minsStudied) {
    const safeTopic = (topic || '').trim()
    const mins = Math.max(1, Number(minsStudied) || 1)
    const nowLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })

    setStats((prev) => {
      const streaky = applyDailyStreak(prev)
      const prevMap = prev.completedTopics || {}
      const existing = prevMap[safeTopic]
      const nextCompletedTopics = safeTopic
        ? {
            ...prevMap,
            [safeTopic]: {
              sessions: (existing?.sessions || 0) + 1,
              totalMinutes: (existing?.totalMinutes || 0) + mins,
              lastCompletedAt: nowLabel,
            },
          }
        : prevMap

      return {
        ...streaky,
        points: (prev.points || 0) + Math.max(5, Math.round(mins / 3)),
        weeklyCompleted: Math.min(
          prev.weeklyGoalTarget || 7,
          (prev.weeklyCompleted || 0) + 1
        ),
        studyMinutesTotal: (prev.studyMinutesTotal || 0) + mins,
        completedTopics: nextCompletedTopics,
      }
    })
  }

  const customCbts = useMemo(
    () => (Array.isArray(stats.customCbts) ? stats.customCbts : []),
    [stats.customCbts]
  )

  const activeCustomCbt = useMemo(
    () => customCbts.find((c) => c.id === activeCustomCbtId) || null,
    [customCbts, activeCustomCbtId]
  )

  useEffect(() => {
    if (customCbts.length > 0 && !activeCustomCbtId) {
      setActiveCustomCbtId(customCbts[0].id)
    }
  }, [customCbts, activeCustomCbtId])

  const activeCbtCourse = useMemo(() => {
    if (!activeCustomCbt) {
      return { id: 'empty-cbt', title: 'No CBT created yet', topics: [] }
    }
    return {
      id: activeCustomCbt.id,
      title: activeCustomCbt.title,
      topics: [
        {
          id: `${activeCustomCbt.id}-topic`,
          title: activeCustomCbt.topic || 'Custom CBT',
          questions: activeCustomCbt.questions || [],
        },
      ],
    }
  }, [activeCustomCbt])

  const allQuestions = useMemo(
    () =>
      (activeCbtCourse?.topics || []).flatMap((t) =>
        (t.questions || []).map((q) => ({ ...q, topicTitle: t.title, topicId: t.id }))
      ),
    [activeCbtCourse]
  )

  const uploadedMaterials = useMemo(() => {
    const fileItems = (docs || []).map((d) => ({
      id: d.id,
      kind: 'doc',
      title: d.name || 'Uploaded document',
      course: d.course || 'General',
      meta: `${formatBytes(d.size)}${d.reviewed ? ' • Reviewed' : ''}`,
      excerpt: (d.textPreview || '').replace(/\s+/g, ' ').trim(),
      raw: d,
    }))
    const noteItems = (stats.sources || []).map((s) => ({
      id: s.id,
      kind: 'note',
      title: s.title || 'Saved note',
      course: s.course || 'General',
      meta: `Saved note${s.reviewed ? ' • Reviewed' : ''}`,
      excerpt: (s.body || '').replace(/\s+/g, ' ').trim(),
      raw: s,
    }))
    return [...fileItems, ...noteItems]
  }, [docs, stats.sources])

  useEffect(() => {
    if (!aiLaunchSourceKey && uploadedMaterials.length > 0) {
      const first = uploadedMaterials[0]
      setAiLaunchSourceKey(`${first.kind}-${first.id}`)
    }
  }, [uploadedMaterials, aiLaunchSourceKey])

  function importSharedCbtObject(shared, sourceLabel = 'shared link') {
    if (!shared || !Array.isArray(shared.questions) || shared.questions.length === 0) {
      setCbtBuilderMsg('Could not import CBT: invalid or empty share payload.')
      return
    }
    const shareCode = shared.shareCode || generateShareCode()
    const normalized = {
      id: shared.id || `shared-${Date.now()}`,
      shareCode,
      title: shared.title || 'Shared CBT',
      topic: shared.topic || 'Shared Practice',
      durationSeconds: Number(shared.durationSeconds) || cbtDurationSeconds,
      questions: shared.questions,
      createdAt: new Date().toLocaleDateString(),
    }
    saveSharedCbtLocally(normalized)
    setStats((prev) => {
      const existing = prev.customCbts || []
      if (existing.some((c) => c.shareCode === shareCode)) return prev
      return { ...prev, customCbts: [normalized, ...existing] }
    })
    setActiveCustomCbtId(normalized.id)
    setCbtDurationSeconds(normalized.durationSeconds)
    setCbtBuilderMsg(`Imported "${normalized.title}" (${shareCode}) from ${sourceLabel}.`)
  }

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const token = params.get('cbt')
    const code = params.get('code')
    if (token) {
      const decoded = decodeCbtPayload(token)
      if (decoded) {
        importSharedCbtObject(decoded, 'URL')
        return
      }
    }
    if (code) {
      const found = lookupSharedCbtLocally(code)
      if (found) {
        importSharedCbtObject(found, `code ${code}`)
      } else if (isOnline && isSupabaseEnabled()) {
        fetchSharedCbtByCode(code)
          .then((remoteCbt) => {
            if (remoteCbt) importSharedCbtObject(remoteCbt, `code ${code}`)
          })
          .catch(() => {})
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleImportCodeOrLink(e) {
    e.preventDefault()
    const raw = importCodeOrLink.trim()
    if (!raw) return

    try {
      const url = new URL(raw)
      const token = url.searchParams.get('cbt')
      const codeParam = url.searchParams.get('code')
      if (token) {
        const decoded = decodeCbtPayload(token)
        if (decoded) {
          importSharedCbtObject(decoded, 'link')
          setImportCodeOrLink('')
          return
        }
      }
      if (codeParam) {
        const found = lookupSharedCbtLocally(codeParam)
        if (found) {
          importSharedCbtObject(found, `code ${codeParam}`)
          setImportCodeOrLink('')
          return
        }
        if (isOnline && isSupabaseEnabled()) {
          fetchSharedCbtByCode(codeParam)
            .then((remoteCbt) => {
              if (remoteCbt) {
                importSharedCbtObject(remoteCbt, `code ${codeParam}`)
                setImportCodeOrLink('')
              } else {
                setCbtBuilderMsg(
                  'Code not found. Check the code or ask the sender for the full share link.'
                )
              }
            })
            .catch(() => setCbtBuilderMsg('Could not reach Supabase right now.'))
          return
        }
      }
    } catch {
      // Short code
    }

    const foundByCode = lookupSharedCbtLocally(raw)
    if (foundByCode) {
      importSharedCbtObject(foundByCode, `code ${raw.toUpperCase()}`)
      setImportCodeOrLink('')
      return
    }

    if (isOnline && isSupabaseEnabled()) {
      fetchSharedCbtByCode(raw)
        .then((remoteCbt) => {
          if (remoteCbt) {
            importSharedCbtObject(remoteCbt, `code ${raw.toUpperCase()}`)
            setImportCodeOrLink('')
          } else {
            setCbtBuilderMsg(
              'Code not found. Check the code or ask the sender for the full share link.'
            )
          }
        })
        .catch(() =>
          setCbtBuilderMsg('Could not reach Supabase right now. Try the full share link.')
        )
      return
    }

    setCbtBuilderMsg(
      'Code not found on this device. Ask the sender for the full share link so the CBT payload travels in the URL.'
    )
  }

  async function handleCopyShare(cbt, kind) {
    const code = cbt.shareCode || generateShareCode()
    const withCode = { ...cbt, shareCode: code }
    saveSharedCbtLocally(withCode)
    if (isOnline && isSupabaseEnabled()) {
      publishSharedCbt(withCode, { username }).catch(() => {})
    }
    setStats((prev) => ({
      ...prev,
      customCbts: (prev.customCbts || []).map((item) =>
        item.id === cbt.id ? withCode : item
      ),
    }))
    const value = kind === 'link' ? buildCbtShareUrl(withCode) : code
    try {
      await navigator.clipboard?.writeText(value)
      setCopiedKey(`${cbt.id}-${kind}`)
      setTimeout(() => setCopiedKey(''), 2000)
    } catch {
      setCbtBuilderMsg(value)
    }
  }

  async function generateQuestionsForCbt({ materialKey, title, topic, count }) {
    const safeCount = Math.max(1, Math.min(30, Number(count) || 5))
    const topicLabel = (topic || title || 'Course Practice').trim()
    const selectedMat = uploadedMaterials.find(
      (m) => `${m.kind}-${m.id}` === materialKey
    )

    const matchedRag = selectedMat
      ? ragDocs.find(
          (r) =>
            r.id === selectedMat.id ||
            (r.name && r.name.toLowerCase() === selectedMat.title.toLowerCase())
        )
      : null

    const ragChunks =
      matchedRag && typeof docStore.retrieveRelevantChunks === 'function'
        ? docStore.retrieveRelevantChunks([matchedRag], topicLabel, 8).map(chunkToText)
        : []

    const sourceText = (
      selectedMat?.excerpt ||
      ragChunks.join('\n\n') ||
      uploadedMaterials.map((m) => m.excerpt).filter(Boolean).join('\n\n')
    ).slice(0, 4000)

    const endpoint = import.meta.env?.VITE_AI_CBT_ENDPOINT
    if (endpoint && isOnline) {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topicLabel,
          title: (title || '').trim(),
          fileName: selectedMat?.title || '',
          count: safeCount,
          sourceText,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        const generated = Array.isArray(data?.questions) ? data.questions : []
        if (generated.length > 0) {
          return {
            questions: generated.slice(0, safeCount).map((q, idx) => ({
              id: `ai-q-${Date.now()}-${idx + 1}`,
              prompt: q.prompt || `Question ${idx + 1}`,
              options:
                Array.isArray(q.options) && q.options.length === 4
                  ? q.options
                  : ['Option A', 'Option B', 'Option C', 'Option D'],
              answerIndex: Math.max(0, Math.min(3, Number(q.answerIndex) || 0)),
              savedExplanation: q.savedExplanation || '',
            })),
            selectedMat,
          }
        }
      }
    }

    const fallbackQuestions = buildLocalQuestionsFromText(sourceText, topicLabel, safeCount)
    return { questions: fallbackQuestions, selectedMat }
  }

  async function handleLaunchAiCbt(e) {
    e.preventDefault()
    const count = Math.max(1, Math.min(30, Number(aiLaunchCount) || 5))
    const selectedMat = uploadedMaterials.find(
      (m) => `${m.kind}-${m.id}` === aiLaunchSourceKey
    )
    const cleanTitle =
      aiLaunchName.trim() ||
      (selectedMat ? `${selectedMat.title} CBT` : `AI CBT (${count}Q)`)
    const cleanCourseTag = aiLaunchCourseTag.trim() || selectedMat?.course || 'General'
    const durationSec = Math.max(60, Number(aiLaunchDurationSeconds) || 600)

    setAiGeneratingCbt(true)
    setCbtBuilderMsg('')

    try {
      const { questions } = await generateQuestionsForCbt({
        materialKey: aiLaunchSourceKey,
        title: cleanTitle,
        topic: cleanCourseTag,
        count,
      })

      if (!questions.length) {
        setCbtBuilderMsg(
          selectedMat?.kind === 'doc'
            ? `"${selectedMat.title}" has no extracted text in local storage yet. Connect VITE_AI_CBT_ENDPOINT or save a note in Uploads & Notes.`
            : 'No source text found yet. Upload a note/document in Uploads, Notes & Codes or connect VITE_AI_CBT_ENDPOINT.'
        )
        return
      }

      const shareCode = generateShareCode()
      const newCbt = {
        id: `ai-cbt-${Date.now()}`,
        shareCode,
        title: cleanTitle,
        topic: cleanCourseTag,
        durationSeconds: durationSec,
        questions,
        createdAt: new Date().toLocaleDateString(),
      }

      saveSharedCbtLocally(newCbt)
      if (isOnline && isSupabaseEnabled()) {
        publishSharedCbt(newCbt, { username }).catch(() => {})
      }

      setStats((prev) => ({
        ...prev,
        customCbts: [newCbt, ...(prev.customCbts || [])],
      }))
      setActiveCustomCbtId(newCbt.id)
      setCbtDurationSeconds(durationSec)
      setAiLaunchOpen(false)
      setCbtBuilderMsg(`Ready • Share code: ${shareCode}`)
      setCbtFocusOpen(true)
    } catch {
      setCbtBuilderMsg('AI CBT generation failed. Try again or use Create CBT.')
    } finally {
      setAiGeneratingCbt(false)
    }
  }

  function handleChangeQuestionCount(rawCount) {
    const safeCount = Math.max(1, Math.min(30, Number(rawCount) || 1))
    setCbtQuestionCount(safeCount)
    setCbtDraftQuestions((prev) => {
      if (prev.length === safeCount) return prev
      if (prev.length > safeCount) return prev.slice(0, safeCount)
      const extra = Array.from({ length: safeCount - prev.length }, (_, i) => ({
        id: `cq-${prev.length + i + 1}`,
        prompt: '',
        options: ['', '', '', ''],
        answerIndex: 0,
        savedExplanation: '',
      }))
      return [...prev, ...extra]
    })
  }

  function handleSaveCustomCbt(e) {
    e.preventDefault()
    const cleanTitle = cbtTitle.trim() || `Custom CBT (${cbtDraftQuestions.length}Q)`
    const normalizedQuestions = cbtDraftQuestions.map((q, idx) => {
      const opts = (q.options || []).map((o, oIdx) => o.trim() || `Option ${oIdx + 1}`)
      return {
        id: q.id || `cq-${Date.now()}-${idx + 1}`,
        prompt: q.prompt.trim() || `Question ${idx + 1}`,
        options: opts,
        answerIndex: Math.max(0, Math.min(3, Number(q.answerIndex) || 0)),
        savedExplanation: (q.savedExplanation || '').trim(),
      }
    })

    const shareCode = generateShareCode()
    const newCbt = {
      id: `custom-cbt-${Date.now()}`,
      shareCode,
      title: cleanTitle,
      topic: cbtTopic.trim() || 'Custom Practice',
      durationSeconds: cbtDurationSeconds,
      questions: normalizedQuestions,
      createdAt: new Date().toLocaleDateString(),
    }

    saveSharedCbtLocally(newCbt)
    if (isOnline && isSupabaseEnabled()) {
      publishSharedCbt(newCbt, { username }).catch(() => {})
    }

    setStats((prev) => ({
      ...prev,
      customCbts: [newCbt, ...(prev.customCbts || [])],
    }))
    setActiveCustomCbtId(newCbt.id)
    setCbtBuilderOpen(false)
    setCbtTitle('')
    setCbtBuilderMsg(
      `Saved "${cleanTitle}" (${normalizedQuestions.length}Q) • Share code: ${shareCode}`
    )
  }

  const hasCourseTaggedDocs = useMemo(
    () =>
      ragDocs.some((d) => {
        const tag = String(d?.course || '').trim().toLowerCase()
        return Boolean(d?.hasSelectableText) && tag && tag !== 'general'
      }),
    [ragDocs]
  )

  const writtenPrompts = useMemo(
    () =>
      buildDynamicWrittenPrompts(ragDocs, WRITTEN_PROMPTS, {
        allowDynamic: hasCourseTaggedDocs,
      }),
    [ragDocs, hasCourseTaggedDocs]
  )

  const unresolvedMistakes = useMemo(
    () => (stats.mistakes || []).filter((m) => !m.resolved),
    [stats.mistakes]
  )

  const completedTopicCount = useMemo(
    () => Object.keys(stats.completedTopics || {}).length,
    [stats.completedTopics]
  )

  const focusContext = useMemo(() => {
    const topic = (studyFocus.topic || '').trim()
    if (!topic) {
      return { accuracy: null, mistakes: [], excerpts: [], matchingDocs: [] }
    }
    const lower = topic.toLowerCase()
    const keywords = lower.split(/[^a-z0-9]+/).filter((w) => w.length >= 4)

    const accuracy =
      typeof stats.topicAccuracy?.[topic] === 'number'
        ? stats.topicAccuracy[topic]
        : null

    const matchingMistakes = (stats.mistakes || []).filter((m) => {
      const hay = `${m.topicTitle || ''} ${m.prompt || ''}`.toLowerCase()
      return hay.includes(lower) || keywords.some((k) => hay.includes(k))
    })

    const matchingDocsRaw = uploadedMaterials.filter((item) => {
      const hay = `${item.title} ${item.course} ${item.excerpt}`.toLowerCase()
      return hay.includes(lower) || keywords.some((k) => hay.includes(k))
    })

    const pinnedMat = studyFocus.material || null
    const matchingDocs = pinnedMat
      ? [pinnedMat, ...matchingDocsRaw.filter((m) => m.id !== pinnedMat.id)]
      : matchingDocsRaw

    const matchedRag = matchDocsForCourse(ragDocs, topic)
    const pinnedRag = pinnedMat
      ? ragDocs.filter(
          (r) =>
            (pinnedMat.id && r.id === pinnedMat.id) ||
            (r.name && r.name.toLowerCase() === String(pinnedMat.title || '').toLowerCase())
        )
      : []

    const ragPool =
      pinnedRag.length > 0 ? pinnedRag : matchedRag.length > 0 ? matchedRag : []

    let excerpts = []
    if (typeof docStore.retrieveRelevantChunks === 'function' && ragPool.length > 0) {
      excerpts = docStore.retrieveRelevantChunks(ragPool, topic, 4).map((ch) => ({
        source: ch?.source || ch?.docName || pinnedMat?.title || 'Indexed document',
        text: chunkToText(ch),
      }))
    } else if (pinnedMat?.excerpt) {
      excerpts = [{ source: pinnedMat.title, text: pinnedMat.excerpt.slice(0, 420) }]
    } else if (matchingDocsRaw.length > 0) {
      excerpts = matchingDocsRaw
        .filter((m) => m.excerpt)
        .slice(0, 4)
        .map((m) => ({ source: m.title, text: m.excerpt.slice(0, 420) }))
    }

    return {
      accuracy,
      mistakes: matchingMistakes.slice(0, 5),
      excerpts: excerpts.filter((e) => e.text && e.text !== '[object Object]'),
      matchingDocs: matchingDocs.slice(0, 5),
    }
  }, [
    studyFocus.topic,
    studyFocus.material,
    stats.topicAccuracy,
    stats.mistakes,
    uploadedMaterials,
    ragDocs,
  ])

  const badges = useMemo(() => computeBadges(stats), [stats])

  const avgScore = useMemo(() => {
    if (!stats.attempts?.length) return 0
    return Math.round(
      stats.attempts.reduce((sum, a) => sum + a.percent, 0) / stats.attempts.length
    )
  }, [stats.attempts])

  const filteredDocs = useMemo(() => {
    const q = resourceQuery.trim().toLowerCase()
    return docs.filter((d) => {
      if (onlyUnreviewed && d.reviewed) return false
      if (!q) return true
      return (
        (d.name || '').toLowerCase().includes(q) ||
        (d.course || '').toLowerCase().includes(q) ||
        (d.textPreview || '').toLowerCase().includes(q)
      )
    })
  }, [docs, resourceQuery, onlyUnreviewed])

  const filteredSources = useMemo(() => {
    const q = resourceQuery.trim().toLowerCase()
    return (stats.sources || []).filter((s) => {
      if (onlyUnreviewed && s.reviewed) return false
      if (!q) return true
      return (
        (s.title || '').toLowerCase().includes(q) ||
        (s.course || '').toLowerCase().includes(q) ||
        (s.body || '').toLowerCase().includes(q)
      )
    })
  }, [stats.sources, resourceQuery, onlyUnreviewed])

  function openAi(
    title,
    fallback = '',
    topicId = 'ollama-cached',
    questionId = '',
    docItem = null
  ) {
    setStats((prev) => ({
      ...applyDailyStreak(prev),
      aiQuestionsCount: (prev.aiQuestionsCount || 0) + 1,
    }))
    const currentDoc = toCurrentDoc(docItem)
    setAiContext({
      title,
      fallback,
      topicId,
      questionId,
      activeDocId: currentDoc?.id || '',
      currentDoc,
    })
    setAiOpen(true)
  }

  function recordCbtAttempt({ questions, answers: pickedMap, correct, total, percent }) {
    const nextTopicAcc = { ...stats.topicAccuracy }
    const missedNow = []

    for (const q of questions) {
      const picked = pickedMap[q.id]
      const ok = picked === q.answerIndex
      const prevAcc = nextTopicAcc[q.topicTitle] ?? 65
      nextTopicAcc[q.topicTitle] = Math.max(
        0,
        Math.min(100, Math.round(prevAcc * 0.65 + (ok ? 100 : 15) * 0.35))
      )
      if (!ok) {
        missedNow.push({
          id: q.id,
          topicTitle: q.topicTitle,
          prompt: q.prompt,
          options: q.options || [],
          answerIndex: q.answerIndex,
          savedExplanation: q.savedExplanation || '',
          resolved: false,
          missedAt: new Date().toLocaleDateString(),
        })
      }
    }

    const attempt = {
      id: Date.now(),
      course: activeCbtCourse?.title || 'Course',
      score: `${correct}/${total}`,
      percent,
      at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }

    setStats((prev) => {
      const streaky = applyDailyStreak(prev)
      const existingById = new Map((prev.mistakes || []).map((m) => [m.id, m]))
      for (const m of missedNow) {
        existingById.set(m.id, m)
      }
      return {
        ...streaky,
        points: prev.points + correct * 25 + 10,
        weeklyCompleted: Math.min(prev.weeklyGoalTarget, prev.weeklyCompleted + 1),
        topicAccuracy: nextTopicAcc,
        mistakes: Array.from(existingById.values()).slice(0, 30),
        attempts: [attempt, ...prev.attempts].slice(0, 12),
      }
    })
  }

  function finishCbt() {
    setSubmitted(true)
    setCbtActive(false)
    let correct = 0
    for (const q of allQuestions) {
      if (answers[q.id] === q.answerIndex) correct += 1
    }
    const total = Math.max(1, allQuestions.length)
    const percent = Math.round((correct / total) * 100)
    recordCbtAttempt({
      questions: allQuestions,
      answers,
      correct,
      total: allQuestions.length,
      percent,
    })
  }

  function handleGradeWritten(item) {
    const draft = writtenDrafts[item.id] || ''
    const res = scoreWrittenDraft(draft, item.keywords)
    setWrittenResults((prev) => ({ ...prev, [item.id]: res }))
    setStats((prev) => ({
      ...applyDailyStreak(prev),
      points: prev.points + Math.round(res.score / 5),
    }))
  }

  function handleSubmitRemediation() {
    const resolvedIds = new Set()
    for (const m of unresolvedMistakes) {
      if (remediationAnswers[m.id] === m.answerIndex) {
        resolvedIds.add(m.id)
      }
    }
    setRemediationSubmitted(true)
    setStats((prev) => ({
      ...applyDailyStreak(prev),
      points: prev.points + resolvedIds.size * 20,
      mistakes: (prev.mistakes || []).map((m) =>
        resolvedIds.has(m.id) ? { ...m, resolved: true } : m
      ),
    }))
  }

  function handleAddSource(e) {
    e.preventDefault()
    if (!noteTitle.trim() || !noteBody.trim()) return
    setStats((prev) => ({
      ...applyDailyStreak(prev),
      sources: [
        {
          id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: noteTitle.trim(),
          course: noteCourse || 'General',
          body: noteBody.trim(),
          reviewed: false,
          savedOffline: true,
        },
        ...(prev.sources || []),
      ],
    }))
    setNoteTitle('')
    setNoteBody('')
    setPackMsg('Saved note to offline storage.')
  }

  function handleDeleteSource(sourceId) {
    setStats((prev) => ({
      ...prev,
      sources: (prev.sources || []).filter((s) => s.id !== sourceId),
    }))
    if (viewerItem?.kind === 'note' && viewerItem?.id === sourceId) {
      setViewerItem(null)
    }
    setPackMsg('Removed saved note.')
  }

  function handleUnlockPack(e) {
    e.preventDefault()
    const clean = classCode.trim().toUpperCase()
    if (!clean) return
    if (stats.unlockedPacks.includes(clean)) {
      setPackMsg(`Pack "${clean}" is already unlocked on this device.`)
      return
    }
    setStats((prev) => ({
      ...prev,
      unlockedPacks: [...prev.unlockedPacks, clean],
      points: prev.points + 30,
    }))
    setPackMsg(`Unlocked prototype class pack "${clean}" (stored locally).`)
    setClassCode('')
  }

  async function handleUploadDocument(e) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const lower = file.name.toLowerCase()
      const isTextDoc =
        lower.endsWith('.txt') ||
        lower.endsWith('.md') ||
        lower.endsWith('.csv') ||
        file.type.startsWith('text/')

      const textPreview = isTextDoc ? (await file.text()).slice(0, 8000) : ''
      const buffer = isTextDoc ? null : await file.arrayBuffer()

      const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const nextDocs = await saveUserDocument(username, {
        id: docId,
        name: file.name,
        course: docCourse || 'General',
        type: file.type || 'application/octet-stream',
        size: file.size,
        textPreview,
        buffer,
        reviewed: false,
        createdAt: Date.now(),
      })

      setDocs(nextDocs)
      setPackMsg(
        isTextDoc
          ? `Saved "${file.name}" under ${docCourse} (persists across refreshes).`
          : `Stored "${file.name}" under ${docCourse} in IndexedDB.`
      )
    } catch (err) {
      setPackMsg(err?.message || 'Could not save document offline.')
    } finally {
      e.target.value = ''
    }
  }

  async function handleClearRagIndex() {
    try {
      await clearRagStoreSafe()
      setRagDocs([])
      setPackMsg('Cleared indexed RAG documents.')
    } catch {
      setPackMsg('Could not clear RAG index automatically.')
    }
  }

  async function handleDeleteDoc(docId) {
    setDocs((prev) => prev.filter((d) => d.id !== docId))
    if (viewerItem?.kind === 'doc' && viewerItem?.id === docId) {
      setViewerItem(null)
    }
    const nextDocs = await deleteUserDocument(username, docId)
    setDocs(nextDocs)
    setPackMsg('Removed uploaded document from offline storage.')
  }

  async function handleToggleReviewed(target) {
    if (target.kind === 'doc') {
      const nextReviewed = !target.reviewed
      const updated = { ...target, reviewed: nextReviewed }
      delete updated.kind
      const nextDocs = await saveUserDocument(username, updated)
      setDocs(nextDocs)
      setViewerItem((prev) =>
        prev?.id === target.id ? { ...prev, reviewed: nextReviewed } : prev
      )
      if (nextReviewed) {
        setStats((prev) => ({
          ...applyDailyStreak(prev),
          weeklyCompleted: Math.min(prev.weeklyGoalTarget, prev.weeklyCompleted + 1),
          points: prev.points + 10,
          reviewedCount: (prev.reviewedCount || 0) + 1,
        }))
      }
      return
    }

    setStats((prev) => ({
      ...prev,
      sources: (prev.sources || []).map((s) =>
        s.id === target.id ? { ...s, reviewed: !s.reviewed } : s
      ),
    }))
    setViewerItem((prev) =>
      prev?.id === target.id ? { ...prev, reviewed: !target.reviewed } : prev
    )
    if (!target.reviewed) {
      setStats((prev) => ({
        ...applyDailyStreak(prev),
        weeklyCompleted: Math.min(prev.weeklyGoalTarget, prev.weeklyCompleted + 1),
        points: prev.points + 10,
        reviewedCount: (prev.reviewedCount || 0) + 1,
      }))
    }
  }

  function handleQueueQuestion(e) {
    e.preventDefault()
    if (!questionDraft.trim()) return
    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })
    const item = {
      id: `q-${Date.now()}`,
      text: questionDraft.trim(),
      status: isOnline ? 'Sent (waiting for reply)' : 'Queued offline',
      createdAt: nowTime,
      sentAt: isOnline ? nowTime : null,
      replies: [],
    }
    setStats((prev) => ({
      ...prev,
      outbox: [item, ...(prev.outbox || [])],
    }))
    if (isOnline) {
      channelRef.current?.postMessage({ type: 'sync_question', item })
    }
    setQuestionDraft('')
  }

  function flushOutbox() {
    if (!isOnline) return
    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })
    setStats((prev) => {
      const nextOutbox = (prev.outbox || []).map((item) => {
        if (item.status.includes('Queued')) {
          const updated = {
            ...item,
            status: 'Sent (waiting for reply)',
            sentAt: nowTime,
          }
          channelRef.current?.postMessage({ type: 'sync_question', item: updated })
          return updated
        }
        return item
      })
      return { ...prev, outbox: nextOutbox }
    })
  }

  function handleSendSimulatedReply(questionId) {
    const text = (replyDrafts[questionId] || '').trim()
    if (!text) return
    const reply = {
      id: `r-${Date.now()}`,
      author: 'Coursemate (Simulated)',
      text,
      at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
    setStats((prev) => ({
      ...prev,
      outbox: (prev.outbox || []).map((q) =>
        q.id === questionId
          ? { ...q, status: 'Answered', replies: [...(q.replies || []), reply] }
          : q
      ),
    }))
    channelRef.current?.postMessage({ type: 'add_reply', questionId, reply })
    setReplyDrafts((prev) => ({ ...prev, [questionId]: '' }))
    setReplyingToId(null)
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const secs = String(secondsLeft % 60).padStart(2, '0')

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-8 px-6 py-8 md:flex-row lg:px-10">
      <DashboardSidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        session={session}
        onLogout={onLogout}
        outboxCount={(stats.outbox || []).filter((o) => o.status.includes('Queued')).length}
      />

      <div className="min-w-0 flex-1 space-y-8 scroll-mt-24">
        {/* Home & Metrics: streak/welcome banner, 4 metric cards, and the topic analytics graph */}
        {section === 'overview' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl border border-white/10 bg-navy-soft/75 p-7 scroll-mt-24 lg:p-8">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Badge variant="amber">
                    {session?.level || '300L'} • {session?.role || 'Student'}
                  </Badge>
                  <Badge variant={isOnline ? 'green' : 'amber'}>
                    <WifiOff className="h-3.5 w-3.5" />
                    {isOnline ? 'Online (cache ready)' : 'Offline mode'}
                  </Badge>
                </div>
                <h1 className="mt-3 text-3xl font-bold text-surface lg:text-4xl">
                  Welcome back, {session?.name || session?.username || 'Student'}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Your study streak, key metrics, and topic mastery at a glance. Open a section on the left for materials, timed CBT, or rooms.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => openAi('Study Assistant', '', 'ollama-cached', '', docs[0] || null)}
                >
                  <Bot className="h-4 w-4" /> Ask AI
                </Button>
                <Button
                  type="button"
                  size="lg"
                  disabled={allQuestions.length === 0}
                  onClick={() => setCbtFocusOpen(true)}
                >
                  <Timer className="h-4 w-4" /> Start Timed CBT
                </Button>
              </div>
            </div>

            <section className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-6">
                <div className="flex items-center justify-between text-amber">
                  <span className="text-xs font-semibold uppercase tracking-wider">Study Streak</span>
                  <Flame className="h-4 w-4" />
                </div>
                <p className="mt-3 font-display text-4xl font-bold text-surface">
                  {stats.streakDays}d
                </p>
                <p className="mt-1.5 text-xs text-muted">Best: {stats.bestStreak} days</p>
              </Card>

              <Card className="p-6">
                <div className="flex items-center justify-between text-green">
                  <span className="text-xs font-semibold uppercase tracking-wider">Avg CBT Score</span>
                  <BarChart3 className="h-4 w-4" />
                </div>
                <p className="mt-3 font-display text-4xl font-bold text-surface">{avgScore}%</p>
                <p className="mt-1.5 text-xs text-muted">{stats.attempts.length} attempts logged</p>
              </Card>

              <Card className="p-6">
                <div className="flex items-center justify-between text-amber">
                  <span className="text-xs font-semibold uppercase tracking-wider">XP Points</span>
                  <Award className="h-4 w-4" />
                </div>
                <p className="mt-3 font-display text-4xl font-bold text-surface">{stats.points}</p>
                <p className="mt-1.5 text-xs text-muted">See ranks in Streaks &amp; Achievements</p>
              </Card>

              <Card className="p-6">
                <div className="flex items-center justify-between text-coral">
                  <span className="text-xs font-semibold uppercase tracking-wider">Study Time</span>
                  <Calendar className="h-4 w-4" />
                </div>
                <p className="mt-3 font-display text-4xl font-bold text-surface">
                  {stats.studyMinutesTotal || 0}m
                </p>
                <p className="mt-1.5 text-xs text-muted">
                  {completedTopicCount} topics finished • Exam: {stats.examDate}
                </p>
              </Card>
            </section>

            <section>
              <TopicAnalyticsChart topicAccuracy={stats.topicAccuracy} />
            </section>
          </>
        )}

        {(section === 'badges' || section === 'streaks') && (
          <StreaksBadgesSection
            session={session}
            stats={stats}
            badges={badges}
            docsCount={docs.length}
            onClaimReward={({ weekKey, bonusPoints }) =>
              setStats((prev) => ({
                ...prev,
                claimedWeeklyRewardWeek: weekKey,
                points: (prev.points || 0) + bonusPoints,
              }))
            }
          />
        )}

        {section === 'board' && (
          <BoardExplainerPage
            docs={docs}
            sources={stats.sources || []}
            ragDocs={ragDocs}
            initialDoc={docs[0] || null}
            onAskAi={(title, fallback) =>
              openAi(title, fallback, 'board-explainer', '', docs[0] || null)
            }
          />
        )}

        {(section === 'subscription' || section === 'billing') && (
          <SubscriptionSection
            stats={stats}
            onSelectPlan={(planId) =>
              setStats((prev) => ({ ...prev, subscriptionPlan: planId }))
            }
          />
        )}

        {section === 'account' && (
          <Card className="p-7">
            <CardHeader className="mb-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-xl">Profile &amp; Account</CardTitle>
                  <CardDescription>
                    Manage your local OffLearn profile and session on this device.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2.5">
                  <Badge variant="amber">
                    {session?.level || '300L'} • {session?.role || 'Student'}
                  </Badge>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setAccountSavedMsg('')
                      setEditingAccount((v) => !v)
                    }}
                  >
                    {editingAccount ? 'Cancel' : 'Edit profile'}
                  </Button>
                </div>
              </div>
            </CardHeader>

            {accountSavedMsg && (
              <p className="mb-4 rounded-xl border border-green/30 bg-green/10 px-4 py-2 text-xs font-semibold text-green">
                {accountSavedMsg}
              </p>
            )}

            {editingAccount ? (
              <form onSubmit={handleSaveAccount} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-muted">Display Name</span>
                    <input
                      type="text"
                      value={accountDraft.name}
                      onChange={(e) =>
                        setAccountDraft((prev) => ({ ...prev, name: e.target.value }))
                      }
                      className="w-full rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-sm text-surface"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="text-muted">Username</span>
                    <input
                      type="text"
                      value={accountDraft.username}
                      onChange={(e) =>
                        setAccountDraft((prev) => ({ ...prev, username: e.target.value }))
                      }
                      className="w-full rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-sm text-surface"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="text-muted">Level</span>
                    <input
                      type="text"
                      value={accountDraft.level}
                      onChange={(e) =>
                        setAccountDraft((prev) => ({ ...prev, level: e.target.value }))
                      }
                      className="w-full rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-sm text-surface"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="text-muted">Role</span>
                    <input
                      type="text"
                      value={accountDraft.role}
                      onChange={(e) =>
                        setAccountDraft((prev) => ({ ...prev, role: e.target.value }))
                      }
                      className="w-full rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-sm text-surface"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button type="submit" size="sm">
                    Save changes
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setEditingAccount(false)}
                  >
                    Discard
                  </Button>
                </div>
              </form>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-navy/55 p-4 text-xs">
                  <p className="text-muted">Display Name</p>
                  <p className="mt-1 text-sm font-bold text-surface">
                    {session?.name || session?.username || 'Student'}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-navy/55 p-4 text-xs">
                  <p className="text-muted">Username</p>
                  <p className="mt-1 text-sm font-bold text-surface">
                    {session?.username || 'guest'}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <Button type="button" variant="outline" size="sm" onClick={onLogout}>
                Log out
              </Button>
            </div>
          </Card>
        )}

        {section === 'courses' && (
          <>
            <Card className="p-7">
              <CardHeader className="mb-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-xl">Uploaded Files, Notes &amp; Explanations</CardTitle>
                    <CardDescription>
                      Open any uploaded PDF, text file, or note—or ask AI to explain it.
                    </CardDescription>
                  </div>
                  <Badge variant={uploadedMaterials.length ? 'green' : 'outline'}>
                    {uploadedMaterials.length} uploaded
                  </Badge>
                </div>
              </CardHeader>

              {uploadedMaterials.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-navy/40 p-6 text-xs text-muted">
                  No documents or notes uploaded yet. Add lecture files in{' '}
                  <strong className="text-surface">Uploads, Notes &amp; Codes</strong>.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {uploadedMaterials.map((item) => {
                    const ragMatch = ragDocs.find((r) => r.name === item.title)
                    const noText = item.kind === 'doc' && ragMatch && !ragMatch.hasSelectableText
                    return (
                      <div
                        key={`${item.kind}-${item.id}`}
                        className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-navy/55 p-5"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Badge variant={item.kind === 'doc' ? 'amber' : 'green'}>
                              {item.course}
                            </Badge>
                            <span className="text-[11px] text-muted">
                              {item.meta}
                              {noText ? ' • scanned' : ''}
                            </span>
                          </div>
                          <h3 className="mt-3 text-base font-bold text-surface">{item.title}</h3>
                          {item.excerpt && (
                            <p className="mt-1.5 line-clamp-2 text-xs text-muted">
                              {item.excerpt}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setViewerItem({ ...item.raw, kind: item.kind })}
                          >
                            <Eye className="h-3.5 w-3.5" /> Open
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              openAi(
                                `Explain: ${item.title}`,
                                item.excerpt || '',
                                'uploaded-doc',
                                item.id,
                                item.raw
                              )
                            }
                          >
                            <Bot className="h-3.5 w-3.5" /> Explain
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="mt-6 border-t border-white/10 pt-5">
                <button
                  type="button"
                  onClick={() => setSampleBanksOpen((o) => !o)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-2xl border border-white/10 bg-navy/45 px-4 py-3 text-left text-xs font-semibold text-muted transition hover:border-white/20 hover:text-surface"
                >
                  <span className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-amber" />
                    Starter Practice Banks (Sample CBT — not from your uploads)
                  </span>
                  <span className="flex items-center gap-1.5">
                    {DEFAULT_COURSES.length} banks
                    {sampleBanksOpen ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {sampleBanksOpen && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {DEFAULT_COURSES.map((c) => {
                      const qCount = (c.topics || []).reduce(
                        (sum, t) => sum + (t.questions?.length || 0),
                        0
                      )
                      const matchedDocs = matchDocsForCourse(ragDocs, c.title)
                      const topExcerpts =
                        matchedDocs.length > 0 &&
                        typeof docStore.retrieveRelevantChunks === 'function'
                          ? docStore.retrieveRelevantChunks(matchedDocs, c.title, 1)
                          : []
                      return (
                        <Link
                          key={c.id}
                          to={`/dashboard/courses/${c.id}`}
                          state={{
                            course: c,
                            matchedDocs,
                            preloadedExcerpts: topExcerpts,
                          }}
                          className="group rounded-2xl border border-white/10 bg-navy/40 p-5 transition hover:border-amber/40 hover:bg-navy/70"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="outline">Sample bank</Badge>
                            <ArrowUpRight className="h-4 w-4 text-muted transition group-hover:text-amber" />
                          </div>
                          <h3 className="mt-3 text-base font-bold text-surface">{c.title}</h3>
                          <p className="mt-1 text-xs text-muted">
                            {qCount} starter questions • {c.topics?.length || 0} topics
                          </p>
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            </Card>

            <Card className="p-7">
              <CardHeader className="mb-5">
                <CardTitle className="flex items-center gap-2 text-xl">
                  <PenLine className="h-5 w-5 text-amber" />
                  Written Answer Drills
                </CardTitle>
                <CardDescription>
                  Practice short-answer questions and get instant rubric or AI feedback.
                </CardDescription>
              </CardHeader>
              <div className="space-y-4">
                {writtenPrompts.map((item) => {
                  const res = writtenResults[item.id]
                  const matchedDocs = matchDocsForCourse(ragDocs, item.course)
                  const matchedUserDoc =
                    docs.find((d) => matchedDocs.some((m) => m.name === d.name)) || null
                  const safePreview = chunkToText(item.modelAnswer)

                  return (
                    <div
                      key={item.id}
                      className="space-y-3 rounded-2xl border border-white/10 bg-navy/55 p-5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-amber">
                            {item.course} • {item.topic}
                          </span>
                          <Badge variant={item.isDynamic ? 'green' : 'outline'}>
                            {item.isDynamic ? `From upload: ${item.sourceRef}` : 'Sample prompt'}
                          </Badge>
                        </div>
                        {res && (
                          <Badge variant={res.score >= 65 ? 'green' : 'amber'}>
                            Rubric match: {res.score}%
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-surface">{item.prompt}</p>
                      <textarea
                        rows={3}
                        value={writtenDrafts[item.id] || ''}
                        onChange={(e) =>
                          setWrittenDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Write your explanation here..."
                        className="w-full rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface"
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" onClick={() => handleGradeWritten(item)}>
                          Grade written answer
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            openAi(
                              item.prompt,
                              safePreview,
                              'written-quiz',
                              item.id,
                              matchedUserDoc
                            )
                          }
                        >
                          <Bot className="h-3.5 w-3.5" /> Ask AI feedback
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>
          </>
        )}

        {section === 'cbt' && (
          <Card className="p-7">
            <CardHeader className="mb-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-xl">
                    Timed CBT — {activeCbtCourse?.title || 'Custom CBT'}
                  </CardTitle>
                  <CardDescription>
                    Generate an AI test, build one manually, share a code/link, or import one.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    aria-label="Available times"
                    value={cbtDurationSeconds}
                    onChange={(e) => setCbtDurationSeconds(Number(e.target.value))}
                    className="rounded-xl border border-white/15 bg-navy px-3 py-2 text-xs font-semibold text-surface"
                  >
                    {CBT_TIME_OPTIONS.map((opt) => (
                      <option key={opt.seconds} value={opt.seconds}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setCbtBuilderOpen(false)
                      setAiLaunchOpen((v) => !v)
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5" /> AI CBT
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setAiLaunchOpen(false)
                      setCbtBuilderOpen((v) => !v)
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {cbtBuilderOpen ? 'Close builder' : 'Create CBT'}
                  </Button>
                  <Badge variant="coral">
                    <Timer className="h-3.5 w-3.5" /> {mins}:{secs}
                  </Badge>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={allQuestions.length === 0}
                    onClick={() => setCbtFocusOpen(true)}
                  >
                    Start test
                  </Button>
                </div>
              </div>
            </CardHeader>

            {cbtBuilderMsg && (
              <p className="mb-4 rounded-xl border border-green/30 bg-green/10 px-4 py-2 text-xs font-semibold text-green">
                {cbtBuilderMsg}
              </p>
            )}

            {aiLaunchOpen && (
              <form
                onSubmit={handleLaunchAiCbt}
                className="mb-5 space-y-4 rounded-2xl border border-amber/35 bg-navy/70 p-5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-surface">Generate &amp; Start AI CBT</p>
                    <p className="text-[11px] text-muted">
                      Generates questions, creates a share code, and opens the timed CBT screen immediately.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiLaunchOpen(false)}
                    className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-surface"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <label className="space-y-1">
                    <span className="text-muted">Material</span>
                    <select
                      value={aiLaunchSourceKey}
                      onChange={(e) => setAiLaunchSourceKey(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-navy px-3 py-2.5 text-surface"
                    >
                      <option value="">All uploaded materials</option>
                      {uploadedMaterials.map((m) => (
                        <option key={`${m.kind}-${m.id}`} value={`${m.kind}-${m.id}`}>
                          {m.title} ({m.course})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-muted">CBT name</span>
                    <input
                      type="text"
                      value={aiLaunchName}
                      onChange={(e) => setAiLaunchName(e.target.value)}
                      placeholder="e.g. Lecture 4 Quiz"
                      className="w-full rounded-xl border border-white/15 bg-navy px-3 py-2.5 text-surface"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-muted">Course tag</span>
                    <input
                      type="text"
                      value={aiLaunchCourseTag}
                      onChange={(e) => setAiLaunchCourseTag(e.target.value)}
                      placeholder="e.g. BME 301"
                      className="w-full rounded-xl border border-white/15 bg-navy px-3 py-2.5 text-surface"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-muted">No. of questions</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={aiLaunchCount}
                      onChange={(e) => setAiLaunchCount(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-navy px-3 py-2.5 text-surface"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-muted">Duration</span>
                    <select
                      value={aiLaunchDurationSeconds}
                      onChange={(e) => setAiLaunchDurationSeconds(Number(e.target.value))}
                      className="w-full rounded-xl border border-white/15 bg-navy px-3 py-2.5 text-surface"
                    >
                      {CBT_TIME_OPTIONS.map((opt) => (
                        <option key={opt.seconds} value={opt.seconds}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap justify-end gap-2.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setAiLaunchOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={aiGeneratingCbt}>
                    <Sparkles className="h-3.5 w-3.5" />
                    {aiGeneratingCbt ? 'Generating & starting...' : 'Generate CBT with AI'}
                  </Button>
                </div>
              </form>
            )}

            <form onSubmit={handleImportCodeOrLink} className="mb-4 flex flex-wrap gap-2.5">
              <input
                type="text"
                value={importCodeOrLink}
                onChange={(e) => setImportCodeOrLink(e.target.value)}
                placeholder="Paste a shared CBT link or code (e.g. OFF-BM8K4Q)..."
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface"
              />
              <Button type="submit" size="sm" variant="outline">
                <Link2 className="h-3.5 w-3.5" /> Import CBT
              </Button>
            </form>

            {customCbts.length > 0 && (
              <div className="mb-5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {customCbts.map((cbt) => (
                    <button
                      key={cbt.id}
                      type="button"
                      onClick={() => {
                        setActiveCustomCbtId(cbt.id)
                        if (cbt.durationSeconds) setCbtDurationSeconds(cbt.durationSeconds)
                      }}
                      className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                        activeCustomCbtId === cbt.id
                          ? 'border-amber bg-amber/15 text-amber'
                          : 'border-white/15 bg-navy/55 text-muted hover:text-surface'
                      }`}
                    >
                      {cbt.title} ({cbt.questions?.length || 0}Q)
                    </button>
                  ))}
                </div>

                {activeCustomCbt && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-navy/50 px-4 py-3 text-xs">
                    <div>
                      <span className="text-muted">Share Code: </span>
                      <strong className="font-mono text-amber">
                        {activeCustomCbt.shareCode || 'Pending save'}
                      </strong>
                      <span className="ml-2 text-[11px] text-muted">
                        {isSupabaseEnabled()
                          ? '(Synced to Supabase — works across devices)'
                          : '(Share the link for cross-device access)'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleCopyShare(activeCustomCbt, 'code')}
                      >
                        {copiedKey === `${activeCustomCbt.id}-code` ? (
                          <Check className="h-3.5 w-3.5 text-green" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        Copy code
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleCopyShare(activeCustomCbt, 'link')}
                      >
                        {copiedKey === `${activeCustomCbt.id}-link` ? (
                          <Check className="h-3.5 w-3.5 text-green" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5" />
                        )}
                        Copy share link
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {cbtBuilderOpen ? (
              <form
                onSubmit={handleSaveCustomCbt}
                className="space-y-4 rounded-2xl border border-white/10 bg-navy/55 p-5 text-xs"
              >
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    value={cbtTitle}
                    onChange={(e) => setCbtTitle(e.target.value)}
                    placeholder="CBT title (e.g. GET301 Mid-Sem)"
                    className="rounded-xl border border-white/15 bg-navy px-3.5 py-2.5 text-surface"
                  />
                  <input
                    type="text"
                    value={cbtTopic}
                    onChange={(e) => setCbtTopic(e.target.value)}
                    placeholder="Course / topic tag"
                    className="rounded-xl border border-white/15 bg-navy px-3.5 py-2.5 text-surface"
                  />
                  <label className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-navy px-3.5 py-2 text-muted">
                    <span>No. of questions</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={cbtQuestionCount}
                      onChange={(e) => handleChangeQuestionCount(e.target.value)}
                      className="w-16 rounded-lg border border-white/15 bg-navy-soft px-2 py-1 text-right font-semibold text-surface"
                    />
                  </label>
                </div>

                <div className="space-y-3">
                  {cbtDraftQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="space-y-2.5 rounded-xl border border-white/10 bg-navy/80 p-4"
                    >
                      <p className="font-semibold text-amber">Question {idx + 1}</p>
                      <input
                        type="text"
                        value={q.prompt}
                        onChange={(e) => {
                          const val = e.target.value
                          setCbtDraftQuestions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, prompt: val } : item))
                          )
                        }}
                        placeholder="Enter question prompt..."
                        className="w-full rounded-xl border border-white/15 bg-navy px-3.5 py-2 text-surface"
                      />
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(q.options || []).map((opt, optIdx) => (
                          <input
                            key={`${q.id}-opt-${optIdx}`}
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const val = e.target.value
                              setCbtDraftQuestions((prev) =>
                                prev.map((item, i) => {
                                  if (i !== idx) return item
                                  const nextOpts = [...item.options]
                                  nextOpts[optIdx] = val
                                  return { ...item, options: nextOpts }
                                })
                              )
                            }}
                            placeholder={`Option ${optIdx + 1}`}
                            className="rounded-xl border border-white/15 bg-navy px-3 py-2 text-surface"
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <select
                          value={q.answerIndex}
                          onChange={(e) => {
                            const val = Number(e.target.value)
                            setCbtDraftQuestions((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, answerIndex: val } : item
                              )
                            )
                          }}
                          className="rounded-xl border border-white/15 bg-navy px-3 py-2 font-semibold text-surface"
                        >
                          <option value={0}>Correct: Option 1</option>
                          <option value={1}>Correct: Option 2</option>
                          <option value={2}>Correct: Option 3</option>
                          <option value={3}>Correct: Option 4</option>
                        </select>
                        <input
                          type="text"
                          value={q.savedExplanation || ''}
                          onChange={(e) => {
                            const val = e.target.value
                            setCbtDraftQuestions((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, savedExplanation: val } : item
                              )
                            )
                          }}
                          placeholder="Optional explanation / formula note"
                          className="flex-1 rounded-xl border border-white/15 bg-navy px-3 py-2 text-surface"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <Button type="submit" size="sm">
                    Save &amp; generate share code
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setCbtBuilderOpen(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            ) : allQuestions.length > 0 ? (
              <p className="text-xs text-muted">
                {allQuestions.length} questions ready in {activeCbtCourse?.title} • Timer set to{' '}
                {Math.round(cbtDurationSeconds / 60)} min.
              </p>
            ) : (
              <p className="text-xs text-muted">
                No CBT created yet. Click <strong>AI CBT</strong> to generate and start immediately, or paste a shared code/link above.
              </p>
            )}
          </Card>
        )}

        {section === 'plan' && (
          <>
            <StudyPlannerCard
              uploadedMaterials={uploadedMaterials}
              ragDocs={ragDocs}
              topicAccuracy={stats.topicAccuracy || {}}
              completedTopics={stats.completedTopics || {}}
              examDate={stats.examDate}
              onChangeExamDate={(val) =>
                setStats((prev) => ({ ...prev, examDate: val }))
              }
              schedule={stats.schedule || []}
              onUpdateSchedule={(nextSchedule) =>
                setStats((prev) => ({ ...prev, schedule: nextSchedule }))
              }
              onStartFocusSession={({ topic, minutes, sourceTitle, material }) =>
                setStudyFocus({
                  open: true,
                  topic,
                  minutes: minutes || 60,
                  sourceTitle: sourceTitle || '',
                  material: material || null,
                })
              }
              onCompleteSession={logStudySession}
            />

            <Card className="p-7">
              <CardHeader className="mb-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-xl">
                      Missed Questions &amp; Retry Quiz
                    </CardTitle>
                    <CardDescription>
                      Questions you missed in CBT so you can re-test and clear them.
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={unresolvedMistakes.length ? 'coral' : 'green'}>
                      {unresolvedMistakes.length} unresolved
                    </Badge>
                    {unresolvedMistakes.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setRemediationAnswers({})
                          setRemediationSubmitted(false)
                          setRemediationActive(true)
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Start retry quiz
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>

              {unresolvedMistakes.length === 0 ? (
                <p className="text-xs text-muted">
                  No missed questions right now. Complete a CBT with a missed item to populate this queue.
                </p>
              ) : !remediationActive ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {unresolvedMistakes.slice(0, 4).map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-coral/25 bg-navy/55 p-4 text-xs"
                    >
                      <p className="font-semibold text-coral">{m.topicTitle}</p>
                      <p className="mt-1 font-semibold text-surface">{m.prompt}</p>
                      <p className="mt-1 text-muted">Logged: {m.missedAt || 'This week'}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  {unresolvedMistakes.map((m, idx) => (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-white/10 bg-navy/60 p-4 text-xs"
                    >
                      <p className="font-semibold text-amber">
                        {idx + 1}. {m.topicTitle}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-surface">{m.prompt}</p>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {(m.options || []).map((opt, optIdx) => (
                          <button
                            key={`${m.id}-${optIdx}`}
                            type="button"
                            onClick={() =>
                              setRemediationAnswers((prev) => ({ ...prev, [m.id]: optIdx }))
                            }
                            className={`cursor-pointer rounded-xl border px-3.5 py-2 text-left font-semibold ${
                              remediationAnswers[m.id] === optIdx
                                ? 'border-amber bg-amber/15 text-amber'
                                : 'border-white/10 bg-navy/80 text-surface/85'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" onClick={handleSubmitRemediation}>
                      Check &amp; clear learned items
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setRemediationActive(false)}
                    >
                      Close
                    </Button>
                  </div>
                  {remediationSubmitted && (
                    <p className="text-xs font-semibold text-green">
                      Graded—correctly answered items are now marked resolved.
                    </p>
                  )}
                </div>
              )}
            </Card>

            <LeaderboardCard session={session} stats={stats} docsCount={docs.length} />
          </>
        )}

        {section === 'sources' && (
          <Card className="p-7">
            <CardHeader className="mb-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-xl">
                    Uploads, Notes &amp; Codes
                  </CardTitle>
                  <CardDescription>
                    Tag notes and files to a course, open them offline, and mark them reviewed.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    value={docCourse}
                    onChange={(e) => setDocCourse(e.target.value)}
                    className="rounded-xl border border-white/15 bg-navy px-3 py-2 text-xs font-semibold text-surface"
                  >
                    <option value="General">General</option>
                    {DEFAULT_COURSES.map((c) => (
                      <option key={c.id} value={c.title}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-navy/60 px-3.5 py-2 text-xs font-semibold text-surface hover:bg-white/10">
                    <Upload className="h-3.5 w-3.5" /> Upload document
                    <input
                      type="file"
                      accept=".txt,.md,.csv,.pdf,.doc,.docx,text/plain,text/markdown,text/csv,application/pdf"
                      onChange={handleUploadDocument}
                      className="hidden"
                    />
                  </label>
                  {ragDocs.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleClearRagIndex}
                    >
                      Clear index ({ragDocs.length})
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>

            {packMsg && (
              <p className="mb-4 rounded-xl border border-green/30 bg-green/10 px-4 py-2.5 text-xs font-semibold text-green">
                {packMsg}
              </p>
            )}

            <div className="grid gap-6 md:grid-cols-2">
              <form onSubmit={handleAddSource} className="space-y-3">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Note title (e.g. Thermo Lecture 4)"
                    className="w-full rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface"
                  />
                  <select
                    value={noteCourse}
                    onChange={(e) => setNoteCourse(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-navy px-3 py-2.5 text-xs font-semibold text-surface"
                  >
                    <option value="General">General</option>
                    {DEFAULT_COURSES.map((c) => (
                      <option key={c.id} value={c.title}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={3}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Paste key formulas or summary notes..."
                  className="w-full rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface"
                />
                <Button type="submit" size="sm">
                  <FolderPlus className="h-3.5 w-3.5" /> Save note offline
                </Button>
              </form>

              <div className="space-y-3.5">
                <form onSubmit={handleUnlockPack} className="flex gap-2.5">
                  <input
                    type="text"
                    value={classCode}
                    onChange={(e) => setClassCode(e.target.value)}
                    placeholder="Class code (e.g. GET301-PACK)"
                    className="flex-1 rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface"
                  />
                  <Button type="submit" size="sm" variant="outline">
                    Unlock
                  </Button>
                </form>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
                    <input
                      type="text"
                      value={resourceQuery}
                      onChange={(e) => setResourceQuery(e.target.value)}
                      placeholder="Search notes or docs..."
                      className="w-full rounded-xl border border-white/15 bg-navy py-2 pl-8 pr-3 text-xs text-surface"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnlyUnreviewed((v) => !v)}
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold ${
                      onlyUnreviewed
                        ? 'border-amber bg-amber/15 text-amber'
                        : 'border-white/15 bg-navy/60 text-muted hover:text-surface'
                    }`}
                  >
                    Unreviewed only
                  </button>
                </div>

                <div className="space-y-2.5">
                  {filteredDocs.map((d) => {
                    const ragMatch = ragDocs.find((r) => r.name === d.name)
                    const noText = ragMatch && !ragMatch.hasSelectableText
                    return (
                      <div
                        key={d.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-amber/25 bg-navy/65 p-3.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 font-bold text-surface">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-amber" />
                            <span className="truncate">{d.name}</span>
                          </p>
                          <p className="mt-0.5 text-muted">
                            {d.course || 'General'} • {formatBytes(d.size)}
                            {d.reviewed ? ' • Reviewed' : ''}
                            {noText ? ' • scanned / no text' : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewerItem({ ...d, kind: 'doc' })}
                            className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-amber"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDoc(d.id)}
                            className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-coral"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )
                  })}

                  {filteredSources.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-navy/55 p-3.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-surface">
                          {s.title}{' '}
                          <span className="font-normal text-muted">
                            ({s.course || 'General'}
                            {s.reviewed ? ' • Reviewed' : ''})
                          </span>
                        </p>
                        <p className="mt-1 line-clamp-2 text-muted">{s.body}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewerItem({ ...s, kind: 'note' })}
                          className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-amber"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSource(s.id)}
                          className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-coral"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        )}

        {section === 'outbox' && (
          <>
            <Card className="p-7">
              <CardHeader className="mb-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-xl">Class Questions &amp; Replies</CardTitle>
                    <CardDescription>
                      Draft questions offline; sync when online. Trigger AI intervention on any thread.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!isOnline}
                    onClick={flushOutbox}
                  >
                    <Send className="h-3.5 w-3.5" /> Sync questions
                  </Button>
                </div>
              </CardHeader>
              <form onSubmit={handleQueueQuestion} className="mb-4 flex gap-2.5">
                <input
                  type="text"
                  value={questionDraft}
                  onChange={(e) => setQuestionDraft(e.target.value)}
                  placeholder="Ask coursemates a question (saved offline until synced)..."
                  className="flex-1 rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface"
                />
                <Button type="submit" size="sm">
                  Queue
                </Button>
              </form>
              <div className="space-y-3">
                {(stats.outbox || []).length === 0 ? (
                  <p className="text-xs text-muted">No queued questions yet.</p>
                ) : (
                  (stats.outbox || []).map((item) => {
                    const isAnswered =
                      item.status === 'Answered' || (item.replies?.length || 0) > 0
                    const isQueued = item.status.includes('Queued')
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-white/10 bg-navy/55 p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-surface">{item.text}</p>
                            <p className="mt-0.5 text-[11px] text-muted">
                              {item.createdAt ? `Drafted ${item.createdAt}` : 'Saved locally'}
                              {item.sentAt ? ` • Synced ${item.sentAt}` : ''}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={isQueued ? 'amber' : isAnswered ? 'green' : 'outline'}>
                              {item.status}
                            </Badge>
                            <button
                              type="button"
                              onClick={() =>
                                openAi(
                                  `Group Chat Intervention: ${item.text}`,
                                  '',
                                  'group-chat',
                                  item.id,
                                  docs[0] || null
                                )
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber/40 bg-amber/10 px-2.5 py-1 text-[11px] font-semibold text-amber hover:bg-amber/20"
                            >
                              <Bot className="h-3.5 w-3.5" /> AI intervene
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setReplyingToId((prev) => (prev === item.id ? null : item.id))
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-surface hover:bg-white/10"
                            >
                              <MessageSquareReply className="h-3.5 w-3.5" /> Simulate reply
                            </button>
                          </div>
                        </div>

                        {(item.replies || []).length > 0 && (
                          <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                            {item.replies.map((r) => (
                              <div
                                key={r.id}
                                className="rounded-lg border border-green/25 bg-green/10 px-3 py-2"
                              >
                                <p className="text-[11px] font-bold text-green">
                                  {r.author} • {r.at}
                                </p>
                                <p className="mt-0.5 text-surface/90">{r.text}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        {replyingToId === item.id && (
                          <div className="mt-3 flex gap-2 border-t border-white/10 pt-3">
                            <input
                              type="text"
                              value={replyDrafts[item.id] || ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              placeholder="Type a simulated coursemate reply..."
                              className="flex-1 rounded-lg border border-white/15 bg-navy px-3 py-1.5 text-xs text-surface"
                            />
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleSendSimulatedReply(item.id)}
                            >
                              Reply
                            </Button>
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            </Card>

            <ClassroomSpacesCard
              classrooms={stats.classrooms || []}
              onJoinClassroom={handleJoinClassroom}
            />
          </>
        )}
      </div>

      <StudyFocusMode
        open={studyFocus.open}
        topic={studyFocus.topic}
        plannedMinutes={studyFocus.minutes}
        accuracy={focusContext.accuracy}
        mistakes={focusContext.mistakes}
        excerpts={focusContext.excerpts}
        matchingDocs={focusContext.matchingDocs}
        onExit={() => setStudyFocus((prev) => ({ ...prev, open: false }))}
        onCompleteSession={logStudySession}
        onAskAi={(title, fallback) => {
          const docToPass = studyFocus.material?.raw || docs[0] || null
          openAi(title, fallback, 'study-focus', '', docToPass)
        }}
        onOpenMaterial={(item) => {
          setStudyFocus((prev) => ({ ...prev, open: false }))
          setViewerItem(item.raw ? { ...item.raw, kind: item.kind } : item)
        }}
      />

      <CbtFocusMode
        open={cbtFocusOpen}
        course={activeCbtCourse}
        durationSeconds={cbtDurationSeconds}
        onExit={() => setCbtFocusOpen(false)}
        onSubmitAttempt={recordCbtAttempt}
        onAskAi={(prompt, fallback, topicId, qId) => {
          setCbtFocusOpen(false)
          openAi(prompt, fallback, topicId, qId)
        }}
      />

      <ResourceViewerModal
        item={viewerItem}
        onClose={() => setViewerItem(null)}
        onToggleReviewed={handleToggleReviewed}
        onAskAi={(docTitle, contextPrompt) => {
          const active = viewerItem
          setViewerItem(null)
          openAi(docTitle, contextPrompt, 'ollama-cached', '', active)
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