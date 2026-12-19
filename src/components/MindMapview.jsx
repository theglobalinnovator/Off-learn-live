import { useEffect, useMemo, useState } from 'react'
import {
  Bot,
  CheckCircle2,
  Circle,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Sparkles,
  RefreshCw,
  RotateCcw,
  FileWarning,
} from 'lucide-react'
import { Badge } from './ui/badge'
import { routeAiRequest } from '../lib/aiRouter'
import { extractAndVerifyMindMapJson } from '../lib/verifyAnswer'
import {
  buildContentMindMap,
  extractDocumentText,
} from '../lib/mindMapBuilder'

function toMindMapViewShape(contentMap) {
  if (!contentMap || contentMap.mode === 'empty') {
    return {
      root: contentMap?.root || 'Uploaded Material',
      subtitle: contentMap?.course || 'General',
      source: 'empty',
      branches: [],
    }
  }

  const sourceLabel =
    contentMap.mode === 'toc'
      ? 'Table of contents'
      : contentMap.mode === 'headers'
        ? 'Document headers'
        : 'Extracted from material'

  return {
    root: contentMap.root || 'Uploaded Material',
    subtitle:
      contentMap.course && contentMap.course !== 'General'
        ? `${contentMap.course} • ${sourceLabel}`
        : sourceLabel,
    source: contentMap.mode || 'extracted',
    branches: (contentMap.branches || []).map((b, idx) => {
      const children = (b.children || []).map((c, j) => ({
        id: c.id || `c-${idx}-${j}`,
        label: typeof c === 'string' ? c : c.label || c.title || '',
        detail: typeof c === 'object' ? c.detail || c.summary || '' : '',
        sourceRef: typeof c === 'object' ? c.sourceRef || b.sourceRef || '' : '',
      }))
      return {
        id: b.id || `b-${idx + 1}`,
        title: b.title || `Topic ${idx + 1}`,
        sourceRef: b.sourceRef || '',
        summary: b.summary || '',
        points: children.map((c) => c.label).filter(Boolean),
        children,
      }
    }),
  }
}

export default function MindMapView({
  title,
  text,
  course,
  docItem = null,
  ragDoc = null,
  cachedMap = null,
  onCacheMindMap,
  onAskAi,
  ollamaModel = 'qwen2.5:0.5b',
  geminiKey = '',
}) {
  const effectiveText = useMemo(() => {
    const fromDoc = extractDocumentText(docItem, ragDoc)
    return fromDoc || text || ''
  }, [docItem, ragDoc, text])

  const extractedMap = useMemo(() => {
    const built = buildContentMindMap({
      title,
      course,
      docItem: docItem || { textPreview: effectiveText },
      ragDoc,
    })
    return toMindMapViewShape(built)
  }, [title, course, docItem, ragDoc, effectiveText])

  const [mapData, setMapData] = useState(
    cachedMap?.branches?.length ? cachedMap : extractedMap
  )
  const [expanded, setExpanded] = useState({})
  const [completed, setCompleted] = useState({})
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState('')

  useEffect(() => {
    const active = cachedMap?.branches?.length ? cachedMap : extractedMap
    setMapData(active)
    setCompleted({})
    setGenError('')

    const initialOpen = {}
    ;(active.branches || []).slice(0, 4).forEach((b) => {
      initialOpen[b.id] = true
    })
    setExpanded(initialOpen)
  }, [title, cachedMap, extractedMap])

  function handleRebuildFromStructure() {
    setGenError('')
    setCompleted({})
    setMapData(extractedMap)
    const initialOpen = {}
    ;(extractedMap.branches || []).slice(0, 4).forEach((b) => {
      initialOpen[b.id] = true
    })
    setExpanded(initialOpen)
    onCacheMindMap?.(null)
  }

  async function handleGenerateAiMap() {
    const excerpt = (effectiveText || '').trim().slice(0, 6000)
    if (!excerpt) {
      setGenError('No extracted text on this file yet—paste notes or run OCR first.')
      return
    }
    setGenerating(true)
    setGenError('')

    try {
      const result = await routeAiRequest({
        mode: 'auto',
        ollamaModel,
        geminiKey,
        systemPrompt:
          'Return ONLY valid JSON with shape {"root":string,"subtitle":string,"branches":[{"id":string,"title":string,"sourceRef":string,"summary":string,"children":[{"id":string,"label":string,"detail":string,"sourceRef":string}]}]}. Follow the document Table of Contents or major headers. Up to 10 branches, 3-5 children each, grounded strictly in the text.',
        prompt: `Build a comprehensive NotebookLM-style mind map JSON from the TOC/headers and content of "${title}" (${course || 'General'}):\n\n${excerpt}`,
      })

      const checked = extractAndVerifyMindMapJson(result.text, title)
      if (!checked.valid || !checked.data) {
        throw new Error(checked.error || 'Could not validate AI mind map JSON.')
      }

      const nextMap = {
        ...checked.data,
        branches: (checked.data.branches || []).slice(0, 10),
        source: result.provider,
      }

      setMapData(nextMap)
      onCacheMindMap?.(nextMap)
    } catch (err) {
      setGenError(err?.message || 'AI mind map generation failed.')
    } finally {
      setGenerating(false)
    }
  }

  function toggleBranch(id) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  function toggleNode(id) {
    setCompleted((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const branches = mapData?.branches || []
  const doneCount = branches.filter((b) => completed[b.id]).length
  const totalCount = branches.length
  const hasCachedAi = Boolean(cachedMap?.branches?.length)

  if (mapData?.source === 'empty' || (!effectiveText.trim() && totalCount === 0)) {
    return (
      <div className="rounded-2xl border border-amber/30 bg-navy/60 p-6 text-xs">
        <div className="flex items-start gap-3">
          <FileWarning className="mt-0.5 h-5 w-5 shrink-0 text-amber" />
          <div>
            <p className="text-sm font-bold text-surface">
              No selectable text found in {title}
            </p>
            <p className="mt-1 text-muted">
              This upload appears to be scanned or image-only, so a content-grounded mind map cannot be built yet. Paste notes or run OCR, then reopen Mind Map.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center">
        <div className="w-full max-w-xl rounded-2xl border border-amber/40 bg-amber/15 px-5 py-4 text-center shadow-lg">
          <div className="mb-1.5 flex flex-wrap items-center justify-center gap-2">
            <Badge variant="amber">
              <GitBranch className="mr-1 h-3 w-3" /> Mind Map ({totalCount} branches)
            </Badge>
            <span className="text-[11px] font-semibold text-amber">
              {doneCount}/{totalCount} checked
            </span>
          </div>
          <h3 className="truncate text-base font-bold text-surface sm:text-lg">
            {mapData.root}
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            {mapData.subtitle} {mapData.source ? `• ${mapData.source}` : ''}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() =>
                setExpanded(Object.fromEntries(branches.map((b) => [b.id, true])))
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-navy/70 px-3 py-1.5 text-xs font-semibold text-surface hover:bg-navy"
            >
              Expand all
            </button>
            {hasCachedAi && (
              <button
                type="button"
                onClick={handleRebuildFromStructure}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-navy/70 px-3 py-1.5 text-xs font-semibold text-surface hover:bg-navy"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Rebuild from TOC/Headers
              </button>
            )}
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateAiMap}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber/40 bg-navy/80 px-3 py-1.5 text-xs font-semibold text-amber hover:bg-navy disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`} />
              {generating ? 'Generating JSON...' : 'Generate AI Mind Map'}
            </button>
          </div>
        </div>

        <div className="h-6 w-px bg-amber/45" aria-hidden="true" />
      </div>

      {genError && (
        <p className="rounded-xl border border-coral/35 bg-coral/15 px-4 py-2.5 text-center text-xs text-coral">
          {genError}
        </p>
      )}

      <div className="relative">
        <div
          className="mx-auto hidden h-px w-[84%] bg-amber/30 md:block"
          aria-hidden="true"
        />

        <div className="grid gap-4 pt-3 md:grid-cols-2 xl:grid-cols-3">
          {branches.map((branch, idx) => {
            const isDone = Boolean(completed[branch.id])
            const isOpen = Boolean(expanded[branch.id])
            const subNodes =
              branch.children?.length > 0
                ? branch.children
                : (branch.points || []).map((pt, pIdx) => ({
                    id: `${branch.id}-p-${pIdx}`,
                    label: pt,
                    detail: branch.summary || pt,
                    sourceRef: branch.sourceRef || '',
                  }))

            return (
              <div
                key={branch.id}
                className={`relative flex flex-col justify-between rounded-2xl border p-4 transition ${
                  isDone
                    ? 'border-green/40 bg-green/10'
                    : 'border-white/10 bg-navy/65 hover:border-amber/35'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleBranch(branch.id)}
                        title={isOpen ? 'Collapse sub-nodes' : 'Expand sub-nodes'}
                        className="mt-0.5 cursor-pointer rounded p-0.5 text-muted hover:text-amber"
                      >
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleNode(branch.id)}
                        className="flex min-w-0 cursor-pointer items-start gap-2 text-left"
                      >
                        {isDone ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green" />
                        ) : (
                          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
                        )}
                        <span className="min-w-0">
                          <span className="block text-sm font-bold text-surface">
                            {idx + 1}. {branch.title}
                          </span>
                          {branch.sourceRef && (
                            <span className="block text-[10px] text-muted">
                              {branch.sourceRef}
                            </span>
                          )}
                        </span>
                      </button>
                    </div>

                    {onAskAi && (
                      <button
                        type="button"
                        onClick={() =>
                          onAskAi(
                            `${mapData.root} — ${branch.title}`,
                            `Explain "${branch.title}" from "${mapData.root}" step by step.${
                              subNodes.length
                                ? `\n\nKey points:\n- ${subNodes.map((n) => n.label).join('\n- ')}`
                                : ''
                            }`
                          )
                        }
                        title="Ask AI about this branch"
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-navy-soft/70 px-2 py-1 text-[11px] font-semibold text-amber hover:bg-white/10"
                      >
                        <Bot className="h-3 w-3" /> Ask
                      </button>
                    )}
                  </div>

                  {branch.summary && (
                    <p className="mt-2 pl-6 text-xs text-surface/80">{branch.summary}</p>
                  )}

                  {isOpen && subNodes.length > 0 && (
                    <ul className="ml-6 mt-3 space-y-2 border-l-2 border-amber/35 pl-3 text-xs text-surface/85">
                      {subNodes.map((node) => (
                        <li
                          key={node.id}
                          className="flex items-start justify-between gap-2 rounded-lg bg-navy-soft/60 px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <p className="leading-relaxed">{node.label}</p>
                            {node.sourceRef && (
                              <p className="text-[10px] text-muted">{node.sourceRef}</p>
                            )}
                          </div>
                          {onAskAi && (
                            <button
                              type="button"
                              onClick={() =>
                                onAskAi(
                                  `${branch.title}: ${node.label}`,
                                  node.detail || node.label
                                )
                              }
                              className="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold text-amber hover:bg-amber/15"
                            >
                              Ask AI
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted">
        <Sparkles className="h-3.5 w-3.5 text-amber" />
        Offline TOC/header extraction works locally; AI JSON maps are offline only when served by local Ollama.
      </p>
    </div>
  )
}