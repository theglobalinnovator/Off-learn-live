import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  FileText,
  PenTool,
  Volume2,
  ChevronRight,
  Maximize2,
  Minimize2,
  Image as ImageIcon,
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription } from './ui/card'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import {
  buildBoardStepsFromDoc,
  generateAiBoardSteps,
} from '../lib/boardScriptAi'

const STEP_LABELS = {
  title: 'Overview',
  box: 'Core Breakdown',
  bullets: 'Key Notes',
  formula: 'Formula & Example',
}

function formatStepLabel(step, imageCount = 0) {
  const base = STEP_LABELS[step?.kind] || step?.label || step?.kind || 'Step'
  if (step?.kind === 'box' && imageCount > 0) {
    return `${base} (${imageCount} img)`
  }
  return base
}

function extractTextFromMaterial(material) {
  if (!material) return ''
  if (typeof material.extractedText === 'string' && material.extractedText.trim()) {
    return material.extractedText
  }
  if (typeof material.text === 'string' && material.text.trim()) return material.text
  if (typeof material.textPreview === 'string' && material.textPreview.trim()) {
    return material.textPreview
  }
  if (typeof material.body === 'string' && material.body.trim()) return material.body
  return ''
}

function extractImagesFromMaterial(material, ragDocs = []) {
  if (!material) return []
  const raw = material.raw || material
  const candidates = []

  const pushFromList = (list) => {
    if (!Array.isArray(list)) return
    list.forEach((item, idx) => {
      if (typeof item === 'string' && item.trim()) {
        candidates.push({
          src: item.trim(),
          caption: `Figure ${idx + 1}`,
        })
      } else if (item && typeof item === 'object') {
        const src = item.src || item.url || item.dataUrl || item.image || ''
        if (typeof src === 'string' && src.trim()) {
          candidates.push({
            src: src.trim(),
            caption: item.caption || item.label || item.alt || `Figure ${idx + 1}`,
          })
        }
      }
    })
  }

  pushFromList(raw.images)
  pushFromList(raw.imageUrls)
  pushFromList(raw.previewImages)
  pushFromList(raw.figures)
  pushFromList(raw.media)

  if (typeof raw.thumbnail === 'string' && raw.thumbnail.trim()) {
    candidates.push({ src: raw.thumbnail.trim(), caption: 'Preview' })
  }

  const matchedRag = (ragDocs || []).find(
    (r) =>
      r?.id === material.id ||
      (r?.name &&
        material.name &&
        r.name.toLowerCase() === material.name.toLowerCase())
  )
  if (matchedRag) {
    pushFromList(matchedRag.images)
    pushFromList(matchedRag.figures)
  }

  const seen = new Set()
  return candidates.filter((img) => {
    if (seen.has(img.src)) return false
    seen.add(img.src)
    return true
  })
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const safeW = Math.max(8, w)
  const safeR = Math.min(r, safeW / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + safeR, y)
  ctx.arcTo(x + safeW, y, x + safeW, y + h, safeR)
  ctx.arcTo(x + safeW, y + h, x, y + h, safeR)
  ctx.arcTo(x, y + h, x, y, safeR)
  ctx.arcTo(x, y, x + safeW, y, safeR)
  ctx.closePath()
}

function measureWrappedLines(ctx, text, maxWidth, maxLines = 4) {
  const fullText = String(text || '')
  const words = fullText.split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const lines = []
  let current = ''

  for (const word of words) {
    const test = current ? `${current} ${word}` : word
    if (ctx.measureText(test).width <= maxWidth) {
      current = test
    } else {
      if (current) lines.push(current)
      current = word
      if (lines.length >= maxLines) break
    }
  }
  if (current && lines.length < maxLines) lines.push(current)

  const consumedChars = lines.join(' ').length
  return lines.map((line, i) => {
    const isLastClipped =
      i === maxLines - 1 && consumedChars < fullText.length && !line.endsWith('…')
    return isLastClipped ? `${line}…` : line
  })
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const lines = measureWrappedLines(ctx, text, maxWidth, maxLines)
  lines.forEach((line, i) => {
    ctx.fillText(line, x, y + i * lineHeight)
  })
  return {
    lastY: y + Math.max(0, lines.length - 1) * lineHeight,
    lastLine: lines[lines.length - 1] || '',
    lineCount: lines.length,
  }
}

export default function BoardExplainerPage({
  docs = [],
  sources = [],
  ragDocs = [],
  initialDoc = null,
  onAskAi,
}) {
  const materials = useMemo(() => {
    const fileItems = (docs || []).map((d) => ({
      id: d.id,
      kind: 'doc',
      name: d.name || 'Document',
      course: d.course || 'General',
      textPreview: d.textPreview || '',
      raw: d,
    }))
    const noteItems = (sources || []).map((s) => ({
      id: s.id,
      kind: 'note',
      name: s.title || 'Saved Note',
      course: s.course || 'General',
      body: s.body || '',
      raw: s,
    }))
    return [...fileItems, ...noteItems]
  }, [docs, sources])

  const [selectedId, setSelectedId] = useState(
    () => initialDoc?.id || materials[0]?.id || ''
  )
  const [conceptInput, setConceptInput] = useState('')
  const [steps, setSteps] = useState(() =>
    buildBoardStepsFromDoc(initialDoc || materials[0] || null, '')
  )
  const [boardSource, setBoardSource] = useState('fallback')
  const [generating, setGenerating] = useState(false)

  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [progress, setProgress] = useState(0)
  const [focusStepIdx, setFocusStepIdx] = useState(null)
  const [speakEnabled, setSpeakEnabled] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [previewImage, setPreviewImage] = useState(null)

  const canvasRef = useRef(null)
  const fullscreenShellRef = useRef(null)
  const lastSpokenStepRef = useRef(-1)

  const selectedMaterial = useMemo(
    () => materials.find((m) => m.id === selectedId) || initialDoc || null,
    [materials, selectedId, initialDoc]
  )

  const materialImages = useMemo(
    () => extractImagesFromMaterial(selectedMaterial, ragDocs),
    [selectedMaterial, ragDocs]
  )

  async function runBoardGeneration(material, nextConcept) {
    setGenerating(true)
    setPlaying(false)
    setFocusStepIdx(null)
    setProgress(0)
    lastSpokenStepRef.current = -1
    try {
      const result = await generateAiBoardSteps({
        material,
        ragDocs,
        concept: nextConcept,
      })
      setSteps(result.steps)
      setBoardSource(result.source)
    } finally {
      setGenerating(false)
      setPlaying(true)
    }
  }

  useEffect(() => {
    if (!playing || generating || steps.length === 0) return
    const id = setInterval(() => {
      setProgress((prev) => {
        const next = prev + 0.035 * speed
        if (next >= steps.length) {
          setPlaying(false)
          return steps.length
        }
        return next
      })
    }, 30)
    return () => clearInterval(id)
  }, [playing, generating, speed, steps.length])

  useEffect(() => {
    if (!speakEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return
    }
    const idx =
      focusStepIdx !== null
        ? focusStepIdx
        : Math.min(steps.length - 1, Math.floor(progress))
    if (idx < 0 || idx === lastSpokenStepRef.current || progress === 0) return
    lastSpokenStepRef.current = idx
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(steps[idx].caption)
    utter.rate = speed
    window.speechSynthesis.speak(utter)
  }, [progress, focusStepIdx, speakEnabled, speed, steps])

  useEffect(() => {
    if (!isFullscreen) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        exitFullscreen()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isFullscreen])

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        setIsFullscreen(false)
      }
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [isFullscreen])

  function enterFullscreen() {
    setIsFullscreen(true)
    const el = fullscreenShellRef.current
    if (el?.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen().catch(() => {})
    }
  }

  function exitFullscreen() {
    setIsFullscreen(false)
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {})
    }
  }

  function toggleFullscreen() {
    if (isFullscreen) exitFullscreen()
    else enterFullscreen()
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const width = 960
    const height = 560
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr
      canvas.height = height * dpr
    }

    ctx.save()
    ctx.scale(dpr, dpr)

    // Board background & grid
    ctx.fillStyle = '#0b192c'
    ctx.fillRect(0, 0, width, height)

    ctx.strokeStyle = 'rgba(255,255,255,0.04)'
    ctx.lineWidth = 1
    for (let x = 0; x <= width; x += 36) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    for (let y = 0; y <= height; y += 36) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }

    const padX = 56
    const contentW = width - padX * 2
    ctx.save()
    ctx.beginPath()
    ctx.rect(24, 24, width - 48, height - 48)
    ctx.clip()

    const isIsolated = focusStepIdx !== null && Boolean(steps[focusStepIdx])
    const visibleSteps = isIsolated
      ? [{ step: steps[focusStepIdx], idx: focusStepIdx, localT: 1 }]
      : steps
          .map((step, idx) => ({
            step,
            idx,
            localT: Math.max(0, Math.min(1, progress - idx)),
          }))
          .filter((entry) => entry.localT > 0)

    let cursorY = isIsolated ? 105 : 72
    let penX = padX
    let penY = cursorY

    visibleSteps.forEach(({ step, localT }) => {
      if (step.kind === 'title') {
        ctx.fillStyle = '#f8fafc'
        ctx.font = isIsolated ? '700 34px system-ui, sans-serif' : '700 26px system-ui, sans-serif'
        const chars = Math.floor(String(step.text || '').length * localT)
        const titleMetrics = drawWrappedText(
          ctx,
          String(step.text || '').slice(0, chars),
          padX,
          cursorY,
          contentW,
          isIsolated ? 42 : 32,
          2
        )

        const subY = titleMetrics.lastY + (isIsolated ? 36 : 28)
        ctx.fillStyle = '#f59e0b'
        ctx.font = isIsolated ? '600 16px system-ui, sans-serif' : '600 13px system-ui, sans-serif'
        ctx.fillText(step.sub || '', padX, subY)

        const ruleY = subY + 16
        ctx.strokeStyle = '#f59e0b'
        ctx.lineWidth = 2.5
        const lineEnd = padX + contentW * Math.min(1, localT * 1.4)
        ctx.beginPath()
        ctx.moveTo(padX, ruleY)
        ctx.lineTo(lineEnd, ruleY)
        ctx.stroke()

        penX = Math.min(width - padX, padX + ctx.measureText(titleMetrics.lastLine).width)
        penY = ruleY
        cursorY = ruleY + 28
      }

      if (step.kind === 'box') {
        const fullBoxText = String(step.text || '')
        const maxLines = isIsolated ? 6 : 3
        const lineH = isIsolated ? 28 : 22
        ctx.font = isIsolated ? '500 20px system-ui, sans-serif' : '500 15px system-ui, sans-serif'
        const lineCount = Math.max(1, measureWrappedLines(ctx, fullBoxText, contentW - 44, maxLines).length)
        const boxH = Math.max(isIsolated ? 160 : 82, 56 + lineCount * lineH)

        ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)'
        ctx.lineWidth = 2
        drawRoundedRect(ctx, padX, cursorY, contentW * Math.min(1, localT * 1.8), boxH, 14)
        ctx.stroke()

        if (localT > 0.2) {
          const textT = (localT - 0.2) / 0.8
          ctx.fillStyle = '#f59e0b'
          ctx.font = isIsolated ? '700 13px system-ui, sans-serif' : '700 11px system-ui, sans-serif'
          ctx.fillText(step.label || 'CORE BREAKDOWN', padX + 22, cursorY + 28)

          ctx.fillStyle = '#e2e8f0'
          ctx.font = isIsolated ? '500 20px system-ui, sans-serif' : '500 15px system-ui, sans-serif'
          const shown = fullBoxText.slice(0, Math.floor(fullBoxText.length * textT))
          const boxMetrics = drawWrappedText(
            ctx,
            shown,
            padX + 22,
            cursorY + 58,
            contentW - 44,
            lineH,
            maxLines
          )
          penX = Math.min(
            padX + contentW - 22,
            padX + 22 + ctx.measureText(boxMetrics.lastLine).width
          )
          penY = boxMetrics.lastY
        } else {
          penX = padX + 22
          penY = cursorY + 28
        }

        cursorY += boxH + 18
      }

      if (step.kind === 'bullets') {
        const items = Array.isArray(step.items) ? step.items : []
        items.forEach((item, bIdx) => {
          const bStart = bIdx / Math.max(1, items.length)
          const bT = Math.max(0, Math.min(1, (localT - bStart) * items.length))
          if (bT <= 0) return

          ctx.fillStyle = '#34d399'
          ctx.beginPath()
          ctx.arc(padX + 12, cursorY - 5, isIsolated ? 6 : 4.5, 0, Math.PI * 2)
          ctx.fill()

          ctx.fillStyle = '#f1f5f9'
          ctx.font = isIsolated ? '500 20px system-ui, sans-serif' : '500 15px system-ui, sans-serif'
          const chars = Math.floor(String(item || '').length * bT)
          const bulletMetrics = drawWrappedText(
            ctx,
            String(item || '').slice(0, chars),
            padX + 34,
            cursorY,
            contentW - 40,
            isIsolated ? 28 : 21,
            2
          )
          penX = Math.min(
            width - padX,
            padX + 34 + ctx.measureText(bulletMetrics.lastLine).width
          )
          penY = bulletMetrics.lastY
          cursorY = bulletMetrics.lastY + (isIsolated ? 44 : 30)
        })
        cursorY += 8
      }

      if (step.kind === 'formula') {
        const boxH = isIsolated ? 120 : 54
        ctx.fillStyle = 'rgba(52, 211, 153, 0.12)'
        drawRoundedRect(ctx, padX, cursorY, contentW, boxH, 14)
        ctx.fill()

        ctx.fillStyle = '#6ee7b7'
        ctx.font = isIsolated
          ? '700 20px ui-monospace, SFMono-Regular, monospace'
          : '700 15px ui-monospace, SFMono-Regular, monospace'
        const chars = Math.floor(String(step.text || '').length * localT)
        const formulaMetrics = drawWrappedText(
          ctx,
          String(step.text || '').slice(0, chars),
          padX + 22,
          cursorY + (isIsolated ? 46 : 33),
          contentW - 44,
          26,
          isIsolated ? 3 : 1
        )
        penX = Math.min(
          width - padX,
          padX + 22 + ctx.measureText(formulaMetrics.lastLine).width
        )
        penY = formulaMetrics.lastY
        cursorY += boxH + 18
      }
    })

    if (!isIsolated && playing && !generating && progress < steps.length) {
      ctx.fillStyle = '#f59e0b'
      ctx.beginPath()
      ctx.arc(penX, penY, 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 2
      ctx.stroke()
    }

    ctx.restore()
    ctx.restore()
  }, [steps, progress, focusStepIdx, playing, generating, isFullscreen])

  const activeStep =
    focusStepIdx !== null && steps[focusStepIdx]
      ? steps[focusStepIdx]
      : steps[Math.min(steps.length - 1, Math.max(0, Math.floor(progress)))]

  return (
    <div className="min-w-0 space-y-6">
      <Card className="min-w-0 overflow-hidden p-4 sm:p-7">
        <CardHeader className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2 text-2xl">
                <PenTool className="h-5 w-5 shrink-0 text-amber" /> Interactive AI Board
              </CardTitle>
              <CardDescription>
                Draws a concept breakdown directly from an uploaded document—step by step, offline-first.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={boardSource === 'ai' ? 'green' : 'outline'}>
                {generating
                  ? 'Generating…'
                  : boardSource === 'ai'
                    ? 'AI script'
                    : 'Offline fallback'}
              </Badge>
              <Badge variant="amber">
                {focusStepIdx !== null
                  ? `Focused: ${formatStepLabel(steps[focusStepIdx], materialImages.length)}`
                  : `Step ${Math.min(steps.length, Math.floor(progress) + 1)} / ${steps.length}`}
              </Badge>
            </div>
          </div>
        </CardHeader>

        <div className="mb-5 grid min-w-0 gap-3 md:grid-cols-12">
          <select
            value={selectedId}
            onChange={(e) => {
              const nextId = e.target.value
              setSelectedId(nextId)
              const mat = materials.find((m) => m.id === nextId) || null
              runBoardGeneration(mat, conceptInput)
            }}
            className="w-full min-w-0 rounded-xl border border-white/15 bg-navy px-3.5 py-2.5 text-xs font-semibold text-surface md:col-span-4"
          >
            {materials.length === 0 ? (
              <option value="">No uploaded docs yet (demo board)</option>
            ) : (
              materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.course})
                </option>
              ))
            )}
          </select>

          <input
            type="text"
            value={conceptInput}
            onChange={(e) => setConceptInput(e.target.value)}
            placeholder="Concept to draw (e.g. Kirchhoff's Current Law, Carnot cycle)..."
            className="w-full min-w-0 rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface md:col-span-5"
          />

          <div className="flex min-w-0 flex-wrap gap-2 md:col-span-3">
            <Button
              type="button"
              size="sm"
              className="min-w-0 flex-1 justify-center"
              disabled={generating}
              onClick={() => runBoardGeneration(selectedMaterial, conceptInput)}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" /> Draw board
            </Button>
            {onAskAi && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="shrink-0 justify-center"
                onClick={() =>
                  onAskAi(
                    `Board breakdown: ${conceptInput || selectedMaterial?.name || 'Concept'}`,
                    extractTextFromMaterial(selectedMaterial).slice(0, 1200)
                  )
                }
              >
                AI
              </Button>
            )}
          </div>
        </div>

        <div
          ref={fullscreenShellRef}
          className={
            isFullscreen
              ? 'fixed inset-0 z-50 flex flex-col justify-between gap-3 bg-[#071120] p-4 sm:p-6'
              : 'space-y-4'
          }
        >
          {isFullscreen && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-amber">
                  Interactive AI Board — Full screen
                </p>
                <p className="truncate text-sm font-bold text-surface sm:text-lg">
                  {conceptInput.trim() || selectedMaterial?.name || 'Concept Board'}
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={exitFullscreen}>
                <Minimize2 className="h-3.5 w-3.5" /> Exit (Esc)
              </Button>
            </div>
          )}

          <div
            className={`relative overflow-hidden rounded-2xl border border-white/15 bg-navy ${
              isFullscreen ? 'flex flex-1 items-center justify-center' : ''
            }`}
          >
            {!isFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                title="Expand board to full screen"
                className="absolute right-3 top-3 z-10 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-navy/85 px-2.5 py-1.5 text-[11px] font-semibold text-surface backdrop-blur transition hover:border-amber/60 hover:text-amber"
              >
                <Maximize2 className="h-3.5 w-3.5" /> Full screen
              </button>
            )}
            <canvas
              ref={canvasRef}
              className={`block ${
                isFullscreen
                  ? 'aspect-video max-h-[70vh] w-full max-w-[1280px] object-contain'
                  : 'aspect-video w-full'
              }`}
            />
          </div>

          {materialImages.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-navy/55 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber">
                <ImageIcon className="h-3.5 w-3.5" /> Visual context from material ({materialImages.length})
              </p>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {materialImages.map((img, i) => (
                  <button
                    key={`${img.src}-${i}`}
                    type="button"
                    onClick={() => setPreviewImage(img)}
                    className="shrink-0 cursor-pointer overflow-hidden rounded-xl border border-white/15 bg-navy-soft text-left transition hover:border-amber/60"
                  >
                    <img
                      src={img.src}
                      alt={img.caption}
                      className="h-20 w-32 object-cover sm:h-24 sm:w-40"
                    />
                    <p className="max-w-[128px] truncate px-2 py-1 text-[10px] text-muted sm:max-w-[160px]">
                      {img.caption}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-navy/60 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={generating}
                onClick={() => {
                  setFocusStepIdx(null)
                  if (progress >= steps.length) setProgress(0)
                  setPlaying((p) => !p)
                }}
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? 'Pause' : progress >= steps.length ? 'Replay' : 'Play'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={generating}
                onClick={() => {
                  setFocusStepIdx(null)
                  setProgress(0)
                  lastSpokenStepRef.current = -1
                  setPlaying(true)
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </Button>
              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="rounded-xl border border-white/15 bg-navy px-2.5 py-1.5 text-xs font-semibold text-surface"
              >
                <option value={0.75}>0.75x</option>
                <option value={1}>1x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2x</option>
              </select>
              <button
                type="button"
                onClick={() => setSpeakEnabled((s) => !s)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  speakEnabled
                    ? 'border-amber bg-amber/15 text-amber'
                    : 'border-white/15 text-muted hover:text-surface'
                }`}
              >
                <Volume2 className="h-3.5 w-3.5" /> Voice {speakEnabled ? 'On' : 'Off'}
              </button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={toggleFullscreen}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
                {isFullscreen ? 'Exit' : 'Full screen'}
              </Button>
            </div>

            <p className="flex items-center gap-1.5 text-xs text-muted">
              <FileText className="h-3.5 w-3.5 shrink-0 text-amber" />
              <span>{activeStep?.caption || 'Ready to draw.'}</span>
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {steps.map((s, idx) => {
            const isFocused = focusStepIdx === idx
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setPlaying(false)
                  setFocusStepIdx(idx)
                  setProgress(idx + 1)
                }}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-semibold ${
                  isFocused
                    ? 'border-amber bg-amber/15 text-amber'
                    : 'border-white/10 bg-navy/50 text-surface/85 hover:border-amber/40'
                }`}
              >
                <span>
                  {idx + 1}. {formatStepLabel(s, materialImages.length)}
                </span>
                <ChevronRight className="h-3 w-3 text-muted" />
              </button>
            )
          })}

          {focusStepIdx !== null && (
            <button
              type="button"
              onClick={() => {
                setFocusStepIdx(null)
                setProgress(steps.length)
              }}
              className="inline-flex cursor-pointer items-center rounded-xl border border-amber/40 bg-amber/10 px-3 py-1.5 text-[11px] font-semibold text-amber hover:bg-amber/20"
            >
              Show all steps
            </button>
          )}
        </div>
      </Card>

      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl border border-white/20 bg-navy p-3"
          >
            <img
              src={previewImage.src}
              alt={previewImage.caption}
              className="max-h-[78vh] w-auto rounded-xl object-contain"
            />
            <div className="mt-2 flex items-center justify-between gap-3 px-1">
              <p className="text-xs font-semibold text-surface">{previewImage.caption}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPreviewImage(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}