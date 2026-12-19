import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bot,
  X,
  AlertTriangle,
  Sparkles,
  BookmarkCheck,
  KeyRound,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Copy,
  Check,
  CornerDownRight,
  History,
  Trash2,
  FileText,
  Upload,
  Eye,
} from 'lucide-react'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { routeAiRequest } from '../lib/aiRouter'
import { verifyExplanation } from '../lib/verifyAnswer'
import {
  ingestUploadedFile,
  ingestDocumentSource,
  listStoredDocuments,
  deleteStoredDocument,
  retrieveRelevantChunks,
} from '../lib/docStore'

const DEFAULT_SYSTEM_PROMPT =
  'Always respond in English only. You are a strict document-grounded engineering study assistant. Use plain engineering notation (e.g. omega, pi, Ohm, uF, V/R) with no LaTeX backslashes or code fences. When EXCERPTS are provided, copy the exact matching phrase from EXCERPTS first, then give a short answer. Never invent venues, dates, or facts not present in EXCERPTS.'

const PAGE_SCALE_KEY = 'offlearn_ui_scale'
const THREAD_STORAGE_KEY = 'offlearn_ai_threads_v1'
const MAX_STORED_TURNS = 20

const SUBSCRIPT_MAP = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  a: 'ₐ', e: 'ₑ', i: 'ᵢ', o: 'ₒ', u: 'ᵤ', x: 'ₓ',
  L: 'ₗ', C: '꜀', R: 'ᵣ', m: 'ₘ', n: 'ₙ', s: 'ₛ',
}

const SUPERSCRIPT_MAP = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻',
}

function toSub(str = '') {
  return [...str].map((ch) => SUBSCRIPT_MAP[ch] || `_${ch}`).join('')
}

function toSup(str = '') {
  return [...str].map((ch) => SUPERSCRIPT_MAP[ch] || `^${ch}`).join('')
}

function formatMathForDisplay(raw = '') {
  let out = String(raw || '')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```/g, '').trim())
    .replace(/\\\((.*?)\\\)/g, '$1')
    .replace(/\\\[(.*?)\\\]/g, '$1')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]+)\$/g, '$1')

  for (let i = 0; i < 3; i++) {
    out = out.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '($1 / $2)')
  }

  out = out
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\approx/g, '≈')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\pi/g, 'π')
    .replace(/\\mu/g, 'μ')
    .replace(/\\phi/g, 'φ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\infty/g, '∞')
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, '√($1)')
    .replace(/([A-Za-z0-9\)])_\{([^{}]+)\}/g, (_, base, sub) => `${base}${toSub(sub)}`)
    .replace(/([A-Za-z0-9\)])_([A-Za-z0-9]+)/g, (_, base, sub) => `${base}${toSub(sub)}`)
    .replace(/([A-Za-z0-9\)])\^\{([^{}]+)\}/g, (_, base, sup) => `${base}${toSup(sup)}`)
    .replace(/([A-Za-z0-9\)])\^([0-9+-]+)/g, (_, base, sup) => `${base}${toSup(sup)}`)
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\\([a-zA-Z]+)/g, '$1')
    .replace(/[{}]/g, '')
    .trim()

  return out
}

function finishAtCleanBoundary(text = '') {
  const cleaned = String(text || '').trim()
  if (!cleaned) return ''
  if (/[.!?]["')\]]*$/.test(cleaned)) return cleaned

  const lastSentenceEnd = Math.max(
    cleaned.lastIndexOf('. '),
    cleaned.lastIndexOf('.\n'),
    cleaned.lastIndexOf('! '),
    cleaned.lastIndexOf('!\n'),
    cleaned.lastIndexOf('? '),
    cleaned.lastIndexOf('?\n')
  )

  if (lastSentenceEnd > Math.floor(cleaned.length * 0.45)) {
    const trimmed = cleaned.slice(0, lastSentenceEnd + 1).trim()
    return `${trimmed}\n\n(Stopped at a complete sentence near the output limit.)`
  }
  return `${cleaned}.`
}

function normalizeTopicKey(title = '') {
  const clean = String(title || '').trim().toLowerCase()
  return clean || 'general-study'
}

function getInitialScale() {
  try {
    const saved = Number(localStorage.getItem(PAGE_SCALE_KEY))
    if (saved >= 0.8 && saved <= 1.25) return saved
  } catch {
    // Ignore storage errors
  }
  return 1
}

function loadThreadsFromStorage() {
  try {
    const raw = localStorage.getItem(THREAD_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveThreadsToStorage(threads) {
  try {
    localStorage.setItem(THREAD_STORAGE_KEY, JSON.stringify(threads))
  } catch {
    // Ignore storage errors
  }
}

function buildContextPrompt(turns, nextQuestion, excerpts = []) {
  const sections = []

  if (excerpts.length === 0) {
    const recent = (turns || []).slice(-2)
    if (recent.length > 0) {
      const histBlock = recent
        .map((t, idx) => {
          const shortReply = String(t.reply || '').slice(0, 180).replace(/\s+/g, ' ').trim()
          return `Turn ${idx + 1} Q: ${t.question}\nTurn ${idx + 1} A: ${shortReply}`
        })
        .join('\n')
      sections.push(`Earlier notes:\n${histBlock}`)
    }
  }

  if (excerpts.length > 0) {
    const docBlock = excerpts
      .map((ex, i) => `[EXCERPT ${i + 1} — ${ex.docName} #${ex.chunkIndex + 1}]: ${ex.text}`)
      .join('\n')
    sections.push(`EXCERPTS:\n${docBlock}`)
  }

  sections.push(`QUESTION: ${nextQuestion}`)
  return sections.join('\n\n')
}

export default function LocalAiModal({
  open,
  onClose,
  contextTitle = '',
  activeDocId = '',
  currentDoc = null,
  fallbackText = '',
  expectedAnswer = '',
  onSaveToPack,
}) {
  const topicKey = useMemo(() => normalizeTopicKey(contextTitle), [contextTitle])

  const [mode, setMode] = useState('auto')
  const [ollamaModel, setOllamaModel] = useState('qwen2.5:0.5b')
  const [geminiKey, setGeminiKey] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [showDocs, setShowDocs] = useState(true)
  const [showExcerpts, setShowExcerpts] = useState(false)

  const [docs, setDocs] = useState([])
  const [selectedDocIds, setSelectedDocIds] = useState([])
  const [uploadingDoc, setUploadingDoc] = useState(false)
  const [docNotice, setDocNotice] = useState('')

  const [threads, setThreads] = useState(loadThreadsFromStorage)
  const topicTurns = threads[topicKey] || []

  const [prompt, setPrompt] = useState('')
  const [reply, setReply] = useState('')
  const [provider, setProvider] = useState('')
  const [citations, setCitations] = useState([])
  const [lastExcerpts, setLastExcerpts] = useState([])
  const [verification, setVerification] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [savedNotice, setSavedNotice] = useState('')
  const [copied, setCopied] = useState(false)

  const [compact, setCompact] = useState(true)
  const [size, setSize] = useState({ width: 560, height: 660 })
  const [pageScale, setPageScale] = useState(getInitialScale)
  const dragRef = useRef(null)
  const textareaRef = useRef(null)
  const fileInputRef = useRef(null)

  useEffect(() => {
    saveThreadsToStorage(threads)
  }, [threads])

  useEffect(() => {
    try {
      localStorage.setItem(PAGE_SCALE_KEY, String(pageScale))
      const root = document.documentElement
      root.style.setProperty('--offlearn-scale', String(pageScale))
      if ('zoom' in root.style) {
        root.style.zoom = pageScale === 1 ? '' : String(pageScale)
      }
    } catch {
      // Ignore DOM/storage errors
    }
  }, [pageScale])

  useEffect(() => {
    if (!open) return
    setPrompt(
      contextTitle
        ? `From ${contextTitle}, answer clearly and cite the facts.`
        : ''
    )
    setError('')
    setSavedNotice('')
    setDocNotice('')
    setCopied(false)

    const savedTurns = loadThreadsFromStorage()[topicKey] || []
    setThreads((prev) => ({
      ...prev,
      ...(savedTurns.length ? { [topicKey]: savedTurns } : {}),
    }))

    const latest = savedTurns[savedTurns.length - 1]
    if (latest) {
      setReply(latest.reply || '')
      setProvider(latest.provider || '')
      setVerification(latest.verification || null)
      setCitations(latest.citations || [])
      setLastExcerpts(latest.excerpts || [])
    } else {
      setReply('')
      setProvider('')
      setVerification(null)
      setCitations([])
      setLastExcerpts([])
    }

    let cancelled = false
    ;(async () => {
      try {
        let boundId = activeDocId
        if (currentDoc) {
          setUploadingDoc(true)
          const ingested = await ingestDocumentSource(currentDoc)
          if (ingested?.id) boundId = ingested.id
        }
        const rows = await listStoredDocuments()
        if (cancelled) return
        setDocs(rows)
        if (boundId && rows.some((r) => r.id === boundId)) {
          setSelectedDocIds([boundId])
        } else if (rows.length > 0) {
          setSelectedDocIds([rows[0].id])
        }
      } catch {
        // Ignore errors
      } finally {
        if (!cancelled) setUploadingDoc(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [open, contextTitle, topicKey, activeDocId, currentDoc])

  useEffect(() => {
    function onPointerMove(e) {
      const state = dragRef.current
      if (!state) return
      const dx = e.clientX - state.startX
      const dy = e.clientY - state.startY
      const maxW = Math.max(320, window.innerWidth - 24)
      const maxH = Math.max(320, window.innerHeight - 24)

      setSize({
        width: Math.min(maxW, Math.max(340, state.startW + dx)),
        height: Math.min(maxH, Math.max(340, state.startH + dy)),
      })
    }
    function onPointerUp() {
      dragRef.current = null
    }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [])

  const formattedReply = useMemo(
    () => finishAtCleanBoundary(formatMathForDisplay(reply)),
    [reply]
  )

  if (!open) return null

  function startResize(e) {
    e.preventDefault()
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startW: size.width,
      startH: size.height,
    }
  }

  function stepPageScale(delta) {
    setPageScale((prev) => Math.round(Math.min(1.25, Math.max(0.8, prev + delta)) * 100) / 100)
  }

  function toggleDocSelection(docId) {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    )
  }

  async function handleRemoveDoc(docId) {
    await deleteStoredDocument(docId)
    const rows = await listStoredDocuments()
    setDocs(rows)
    setSelectedDocIds((prev) => prev.filter((id) => id !== docId))
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingDoc(true)
    setDocNotice('')
    try {
      const saved = await ingestUploadedFile(file)
      const rows = await listStoredDocuments()
      setDocs(rows)
      setSelectedDocIds((prev) => (prev.includes(saved.id) ? prev : [saved.id, ...prev]))
      setDocNotice(
        saved.hasSelectableText
          ? `Indexed ${saved.name} (${saved.chunks.length} chunks) offline.`
          : `Saved ${saved.name}, but PDF text extraction returned 0 chunks.`
      )
    } catch {
      setDocNotice('Could not index that file.')
    } finally {
      setUploadingDoc(false)
      e.target.value = ''
    }
  }

  function appendTurn(turn) {
    setThreads((prev) => {
      const existing = prev[topicKey] || []
      const next = [...existing, turn].slice(-MAX_STORED_TURNS)
      return { ...prev, [topicKey]: next }
    })
  }

  function handleClearTopicHistory() {
    setThreads((prev) => {
      const next = { ...prev }
      delete next[topicKey]
      return next
    })
    setReply('')
    setProvider('')
    setVerification(null)
    setCitations([])
    setLastExcerpts([])
    setSavedNotice('Cleared saved topic history on this device.')
  }

  function handleLoadTurn(turn) {
    setError('')
    setSavedNotice('')
    setCopied(false)
    setReply(turn.reply || '')
    setProvider(turn.provider || '')
    setCitations(turn.citations || [])
    setLastExcerpts(turn.excerpts || [])
    setVerification(turn.verification || verifyExplanation(turn.reply || '', { expectedAnswer }))
  }

  async function handleAsk(e) {
    e.preventDefault()
    const cleanQuestion = prompt.trim()
    if (!cleanQuestion) return

    setLoading(true)
    setError('')
    setSavedNotice('')
    setCopied(false)

    const activeDocs = docs.filter((d) => selectedDocIds.includes(d.id))
    const excerpts = retrieveRelevantChunks(activeDocs, cleanQuestion, 3)

    if (activeDocs.length > 0 && excerpts.length === 0) {
      setLoading(false)
      setError('Selected document(s) have 0 indexed text chunks, so AI could not read them.')
      return
    }

    try {
      const routedPrompt = buildContextPrompt(topicTurns, cleanQuestion, excerpts)
      const result = await routeAiRequest({
        mode,
        ollamaModel,
        geminiKey,
        systemPrompt: DEFAULT_SYSTEM_PROMPT,
        prompt: routedPrompt,
      })

      const cleanText = finishAtCleanBoundary(formatMathForDisplay(result.text))
      const check = verifyExplanation(cleanText, { expectedAnswer })
      const refs = excerpts.map((x) => `${x.docName} #${x.chunkIndex + 1}`)

      setReply(cleanText)
      setProvider(result.provider)
      setVerification(check)
      setCitations(refs)
      setLastExcerpts(excerpts)

      appendTurn({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        question: cleanQuestion,
        reply: cleanText,
        provider: result.provider,
        verification: check,
        citations: refs,
        excerpts,
      })
    } catch (err) {
      const hint =
        mode === 'ollama'
          ? 'Local Ollama is not reachable from the browser. Switch Routing to Auto (/api/ai) or use the saved explanation below.'
          : 'Check OPENROUTER_API_KEY in Vercel Environment Variables and redeploy, or use the saved explanation below.'
      setError(`${err?.message || 'Could not reach AI.'} ${hint}`)
    } finally {
      setLoading(false)
    }
  }

  function handleUseSaved() {
    if (!fallbackText) return
    setError('')
    setSavedNotice('')
    setCopied(false)
    const cleanFallback = finishAtCleanBoundary(formatMathForDisplay(fallbackText))
    const check = verifyExplanation(cleanFallback, { expectedAnswer })
    const label = 'Saved offline explanation'

    setProvider(label)
    setReply(cleanFallback)
    setVerification(check)
    setCitations([])
    setLastExcerpts([])

    appendTurn({
      id: `${Date.now()}-saved`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      question: prompt.trim() || contextTitle || 'Saved offline explanation',
      reply: cleanFallback,
      provider: label,
      verification: check,
      citations: [],
      excerpts: [],
    })
  }

  async function handleCopyReply() {
    if (!formattedReply) return
    try {
      await navigator.clipboard.writeText(formattedReply)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Clipboard copy was blocked by the browser.')
    }
  }

  function handleAskFollowUp() {
    const topic = contextTitle || 'this document'
    const lastQ = topicTurns[topicTurns.length - 1]?.question || prompt.trim() || topic
    setPrompt(`Follow-up on "${lastQ}": cite the exact sections from the uploaded document and show one worked example with SI units.`)
    setSavedNotice('')
    requestAnimationFrame(() => {
      textareaRef.current?.focus()
      textareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  function handleSaveExplanation() {
    if (!formattedReply || !onSaveToPack) return
    onSaveToPack({
      prompt: prompt.trim(),
      explanation: formattedReply,
      provider,
    })
    setSavedNotice('Saved to your offline pack cache on this device.')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-x-hidden bg-black/70 p-3 backdrop-blur-sm">
      <div
        style={{
          width: compact ? `${Math.min(size.width, 560)}px` : `${size.width}px`,
          maxWidth: 'calc(100vw - 24px)',
          height: compact ? `${Math.min(size.height, 640)}px` : `${size.height}px`,
          maxHeight: 'calc(100vh - 24px)',
        }}
        className="relative flex flex-col overflow-hidden rounded-2xl border border-white/15 bg-navy-soft shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 shrink-0 text-amber" />
              <h2 className="truncate text-sm font-bold text-surface sm:text-base">Ask AI</h2>
              <Badge className="max-w-[180px] truncate text-[10px]" variant="amber">
                {provider || (mode === 'gemini' ? 'Gemini API' : mode === 'ollama' ? 'Local Ollama' : 'Auto (/api/ai)')}
              </Badge>
            </div>
            <p className="truncate text-[11px] text-muted">
              {selectedDocIds.length} doc{selectedDocIds.length === 1 ? '' : 's'} selected • {topicTurns.length} saved turn{topicTurns.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => stepPageScale(-0.05)}
              title="Zoom out page"
              className="cursor-pointer rounded-lg border border-white/10 bg-navy/60 p-1.5 text-muted hover:text-surface"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPageScale(1)}
              title="Reset page zoom"
              className="cursor-pointer rounded-lg border border-white/10 bg-navy/60 px-1.5 py-1 text-[10px] font-semibold text-muted hover:text-surface"
            >
              {Math.round(pageScale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => stepPageScale(0.05)}
              title="Zoom in page"
              className="cursor-pointer rounded-lg border border-white/10 bg-navy/60 p-1.5 text-muted hover:text-surface"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCompact((v) => !v)}
              title={compact ? 'Expand modal' : 'Compact modal'}
              className="cursor-pointer rounded-lg border border-white/10 bg-navy/60 p-1.5 text-muted hover:text-surface"
            >
              {compact ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setSize({ width: 560, height: 660 })}
              title="Reset modal size"
              className="cursor-pointer rounded-lg border border-white/10 bg-navy/60 p-1.5 text-muted hover:text-surface"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI modal"
              className="cursor-pointer rounded-lg border border-white/10 bg-navy/60 p-1.5 text-muted hover:text-surface"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-3">
          <div className="mb-3 rounded-xl border border-white/10 bg-navy/50 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowDocs((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-amber hover:underline"
              >
                <FileText className="h-3.5 w-3.5" />
                Uploaded documents ({docs.length})
                {showDocs ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingDoc}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-navy/80 px-2 py-0.5 text-[10px] font-semibold text-surface hover:border-amber/60"
                >
                  <Upload className="h-3 w-3 text-amber" />
                  {uploadingDoc ? 'Indexing...' : 'Upload doc'}
                </button>
              </div>
            </div>

            {showDocs && (
              <div className="mt-2 max-h-28 space-y-1 overflow-y-auto pr-1">
                {docs.length === 0 ? (
                  <p className="text-[10px] text-muted">
                    No documents indexed yet. Open a PDF in the viewer or click Upload doc.
                  </p>
                ) : (
                  docs.map((doc) => {
                    const checked = selectedDocIds.includes(doc.id)
                    return (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-navy/80 px-2.5 py-1.5 text-[11px]"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDocSelection(doc.id)}
                            className="accent-amber"
                          />
                          <span className="truncate font-medium text-surface">{doc.name}</span>
                        </label>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="text-[10px] text-muted">
                            {doc.hasSelectableText ? `${doc.chunks?.length || 0} chunks` : 'no text'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveDoc(doc.id)}
                            title="Remove document"
                            className="cursor-pointer text-muted hover:text-coral"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            )}
            {docNotice && <p className="mt-1.5 text-[10px] text-amber">{docNotice}</p>}
          </div>

          {topicTurns.length > 0 && (
            <div className="mb-3 rounded-xl border border-white/10 bg-navy/50 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-amber hover:underline"
                >
                  <History className="h-3.5 w-3.5" />
                  Earlier on this topic ({topicTurns.length})
                  {showHistory ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={handleClearTopicHistory}
                  className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-muted hover:text-coral"
                >
                  <Trash2 className="h-3 w-3" /> Clear topic
                </button>
              </div>

              {showHistory && (
                <div className="mt-2 max-h-32 space-y-1.5 overflow-y-auto pr-1">
                  {topicTurns.map((turn, idx) => (
                    <div
                      key={turn.id || idx}
                      className="flex items-start justify-between gap-2 rounded-lg border border-white/10 bg-navy/80 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-surface">
                          {idx + 1}. {turn.question}
                        </p>
                        <p className="line-clamp-2 text-[10px] text-muted">
                          {turn.provider} • {turn.timestamp || 'Saved'} — {turn.reply}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLoadTurn(turn)}
                        className="shrink-0 cursor-pointer rounded-md border border-white/15 px-2 py-0.5 text-[10px] font-semibold text-amber hover:bg-white/5"
                      >
                        View
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleAsk} className="space-y-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted">Question</label>
              <textarea
                ref={textareaRef}
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask about your uploaded documents or follow up..."
                className="w-full resize-y rounded-xl border border-white/15 bg-navy px-3 py-2 text-xs text-surface sm:text-sm"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-amber hover:underline"
            >
              {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              Advanced routing &amp; demo Gemini key
            </button>

            {showAdvanced && (
              <div className="grid gap-2 rounded-xl border border-white/10 bg-navy/55 p-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted">Routing</label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-navy px-2.5 py-1.5 text-xs text-surface"
                  >
                    <option value="auto">Auto (Hosted /api/ai → Gemini)</option>
                    <option value="ollama">Local Ollama only</option>
                    <option value="gemini">Gemini API only</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted">Ollama model</label>
                  <input
                    type="text"
                    value={ollamaModel}
                    onChange={(e) => setOllamaModel(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-navy px-2.5 py-1.5 text-xs text-surface"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-muted">
                    <KeyRound className="h-3 w-3 text-amber" /> Gemini API key (session only)
                  </label>
                  <input
                    type="password"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    placeholder="AIza... (never committed)"
                    autoComplete="off"
                    className="w-full rounded-lg border border-white/15 bg-navy px-2.5 py-1.5 text-xs text-surface"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={loading} size="sm" type="submit">
                <Sparkles className="h-3.5 w-3.5" />
                {loading ? 'Reading & routing...' : 'Ask AI'}
              </Button>
              {fallbackText && (
                <Button onClick={handleUseSaved} size="sm" type="button" variant="outline">
                  Use saved explanation
                </Button>
              )}
            </div>
          </form>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-coral/40 bg-coral/15 p-3 text-xs text-coral">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          )}

          {formattedReply && (
            <div className="mt-3 space-y-2.5 rounded-2xl border border-green/30 bg-green/10 p-3.5 text-xs leading-relaxed text-surface">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-green">{provider || 'Response'}</p>
                {verification && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-navy/70 px-2 py-0.5 text-[10px] font-semibold text-amber">
                    <ShieldCheck className="h-3 w-3" />
                    {verification.status === 'verified_heuristics'
                      ? 'Code check: units + format OK'
                      : verification.status === 'mismatch'
                        ? 'Code check: answer mismatch'
                        : 'Code check: draft'}
                  </span>
                )}
              </div>

              {citations.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] font-semibold text-amber">
                    Grounded on: {citations.join(' • ')}
                  </p>
                  {lastExcerpts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowExcerpts((v) => !v)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-muted hover:text-surface"
                    >
                      <Eye className="h-3 w-3" />
                      {showExcerpts ? 'Hide excerpts' : 'Inspect excerpts'}
                    </button>
                  )}
                </div>
              )}

              {showExcerpts && lastExcerpts.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-white/10 bg-navy/70 p-2.5 text-[10px] text-muted">
                  {lastExcerpts.map((ex, i) => (
                    <p key={`${ex.docId}-${ex.chunkIndex}-${i}`}>
                      <strong className="text-amber">{ex.docName} #{ex.chunkIndex + 1}:</strong> {ex.text}
                    </p>
                  ))}
                </div>
              )}

              <div className="whitespace-pre-wrap break-words">{formattedReply}</div>

              {verification?.disclaimer && (
                <p className="text-[11px] text-muted">{verification.disclaimer}</p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button onClick={handleCopyReply} size="sm" type="button" variant="outline">
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
                <Button onClick={handleAskFollowUp} size="sm" type="button" variant="outline">
                  <CornerDownRight className="h-3.5 w-3.5" /> Ask follow-up
                </Button>
                {onSaveToPack && (
                  <Button onClick={handleSaveExplanation} size="sm" type="button" variant="outline">
                    <BookmarkCheck className="h-3.5 w-3.5" /> Save to offline pack
                  </Button>
                )}
              </div>
              {savedNotice && <p className="text-xs font-semibold text-amber">{savedNotice}</p>}
            </div>
          )}
        </div>

        <button
          type="button"
          onPointerDown={startResize}
          aria-label="Resize AI modal"
          title="Drag to resize modal"
          className="absolute right-1.5 bottom-1.5 h-4 w-4 cursor-nwse-resize rounded-sm border-r-2 border-b-2 border-amber/70 opacity-80 hover:opacity-100"
        />
      </div>
    </div>
  )
}