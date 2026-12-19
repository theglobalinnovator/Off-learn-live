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
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription } from './ui/card'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import {
  buildBoardStepsFromDoc,
  generateAiBoardSteps,
} from '../lib/boardScriptAi'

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

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
  const fullText = String(text || '')
  const words = fullText.split(/\s+/).filter(Boolean)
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
  lines.forEach((line, i) => {
    const isLastClipped =
      i === maxLines - 1 && consumedChars < fullText.length && !line.endsWith('…')
    const shown = isLastClipped ? `${line}…` : line
    ctx.fillText(shown, x, y + i * lineHeight)
  })

  return {
    lastY: y + Math.max(0, lines.length - 1) * lineHeight,
    lastLine: lines[lines.length - 1] || '',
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
  const [speakEnabled, setSpeakEnabled] = useState(false)

  const canvasRef = useRef(null)
  const lastSpokenStepRef = useRef(-1)

  const selectedMaterial = useMemo(
    () => materials.find((m) => m.id === selectedId) || initialDoc || null,
    [materials, selectedId, initialDoc]
  )

  async function runBoardGeneration(material, nextConcept) {
    setGenerating(true)
    setPlaying(false)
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
    const idx = Math.min(steps.length - 1, Math.floor(progress))
    if (idx < 0 || idx === lastSpokenStepRef.current || progress === 0) return
    lastSpokenStepRef.current = idx
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(steps[idx].caption)
    utter.rate = speed
    window.speechSynthesis.speak(utter)
  }, [progress, speakEnabled, speed, steps])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const width = 960
    const height = 540
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr
      canvas.height = height * dpr
    }

    ctx.save()
    ctx.scale(dpr, dpr)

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

    let penX = 64
    let penY = 76

    steps.forEach((step, idx) => {
      const localT = Math.max(0, Math.min(1, progress - idx))
      if (localT <= 0) return

      if (step.kind === 'title') {
        ctx.fillStyle = '#f8fafc'
        ctx.font = '700 28px system-ui, sans-serif'
        const chars = Math.floor(step.text.length * localT)
        const titleMetrics = drawWrappedText(
          ctx,
          step.text.slice(0, chars),
          56,
          76,
          width - 112,
          34,
          1
        )

        ctx.fillStyle = '#f59e0b'
        ctx.font = '600 13px system-ui, sans-serif'
        ctx.fillText(step.sub, 56, 108)

        ctx.strokeStyle = '#f59e0b'
        ctx.lineWidth = 2.5
        const lineEnd = 56 + (width - 112) * Math.min(1, localT * 1.4)
        ctx.beginPath()
        ctx.moveTo(56, 126)
        ctx.lineTo(lineEnd, 126)
        ctx.stroke()

        penX = Math.min(width - 56, 56 + ctx.measureText(titleMetrics.lastLine).width)
        penY = 126
      }

      if (step.kind === 'box') {
        const boxW = width - 112
        const boxH = 104
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)'
        ctx.lineWidth = 2
        drawRoundedRect(ctx, 56, 152, boxW * Math.min(1, localT * 1.8), boxH, 16)
        ctx.stroke()

        if (localT > 0.25) {
          const textT = (localT - 0.25) / 0.75
          ctx.fillStyle = '#f59e0b'
          ctx.font = '700 11px system-ui, sans-serif'
          ctx.fillText(step.label, 78, 180)

          ctx.fillStyle = '#e2e8f0'
          ctx.font = '500 16px system-ui, sans-serif'
          const shown = step.text.slice(0, Math.floor(step.text.length * textT))
          const boxMetrics = drawWrappedText(ctx, shown, 78, 208, boxW - 44, 24, 2)
          penX = Math.min(56 + boxW - 22, 78 + ctx.measureText(boxMetrics.lastLine).width)
          penY = boxMetrics.lastY
        }
      }

      if (step.kind === 'bullets') {
        const startY = 302
        step.items.forEach((item, bIdx) => {
          const bStart = bIdx / step.items.length
          const bT = Math.max(0, Math.min(1, (localT - bStart) * step.items.length))
          if (bT <= 0) return
          const y = startY + bIdx * 42

          ctx.fillStyle = '#34d399'
          ctx.beginPath()
          ctx.arc(68, y - 5, 4.5, 0, Math.PI * 2)
          ctx.fill()

          ctx.fillStyle = '#f1f5f9'
          ctx.font = '500 16px system-ui, sans-serif'
          const chars = Math.floor(item.length * bT)
          const bulletMetrics = drawWrappedText(
            ctx,
            item.slice(0, chars),
            86,
            y,
            width - 142,
            22,
            1
          )
          penX = Math.min(width - 56, 86 + ctx.measureText(bulletMetrics.lastLine).width)
          penY = y
        })
      }

      if (step.kind === 'formula') {
        const y = 468
        ctx.fillStyle = 'rgba(52, 211, 153, 0.12)'
        drawRoundedRect(ctx, 56, y - 34, width - 112, 54, 14)
        ctx.fill()

        ctx.fillStyle = '#6ee7b7'
        ctx.font = '700 16px ui-monospace, SFMono-Regular, monospace'
        const chars = Math.floor(step.text.length * localT)
        const formulaMetrics = drawWrappedText(
          ctx,
          step.text.slice(0, chars),
          78,
          y,
          width - 156,
          22,
          1
        )
        penX = Math.min(width - 56, 78 + ctx.measureText(formulaMetrics.lastLine).width)
        penY = y
      }
    })

    if (playing && !generating && progress < steps.length) {
      ctx.fillStyle = '#f59e0b'
      ctx.beginPath()
      ctx.arc(penX, penY, 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 2
      ctx.stroke()
    }

    ctx.restore()
  }, [steps, progress, playing, generating])

  const activeStep = steps[Math.min(steps.length - 1, Math.max(0, Math.floor(progress)))]

  return (
    <div className="space-y-6">
      <Card className="p-7">
        <CardHeader className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <PenTool className="h-5 w-5 text-amber" /> Interactive AI Board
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
                Step {Math.min(steps.length, Math.floor(progress) + 1)} / {steps.length}
              </Badge>
            </div>
          </div>
        </CardHeader>

        <div className="mb-5 grid gap-3 md:grid-cols-12">
          <select
            value={selectedId}
            onChange={(e) => {
              const nextId = e.target.value
              setSelectedId(nextId)
              const mat = materials.find((m) => m.id === nextId) || null
              runBoardGeneration(mat, conceptInput)
            }}
            className="rounded-xl border border-white/15 bg-navy px-3.5 py-2.5 text-xs font-semibold text-surface md:col-span-4"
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
            className="rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface md:col-span-5"
          />

          <div className="flex gap-2 md:col-span-3">
            <Button
              type="button"
              size="sm"
              className="flex-1"
              disabled={generating}
              onClick={() => runBoardGeneration(selectedMaterial, conceptInput)}
            >
              <Sparkles className="h-3.5 w-3.5" /> Draw board
            </Button>
            {onAskAi && (
              <Button
                type="button"
                size="sm"
                variant="outline"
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

        <div className="overflow-hidden rounded-2xl border border-white/15 bg-navy">
          <canvas ref={canvasRef} className="block aspect-video w-full" />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-navy/60 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={generating}
              onClick={() => {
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
          </div>

          <p className="flex items-center gap-1.5 text-xs text-muted">
            <FileText className="h-3.5 w-3.5 text-amber" />
            <span>{activeStep?.caption || 'Ready to draw.'}</span>
          </p>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setPlaying(false)
                setProgress(idx + 1)
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/10 bg-navy/50 px-3 py-1.5 text-[11px] font-semibold text-surface/85 hover:border-amber/40"
            >
              <span>
                {idx + 1}. {s.kind}
              </span>
              <ChevronRight className="h-3 w-3 text-muted" />
            </button>
          ))}
        </div>
      </Card>
    </div>
  )
}