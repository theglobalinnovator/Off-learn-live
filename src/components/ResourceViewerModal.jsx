import { useEffect, useMemo, useState } from 'react'
import {
  BookOpen,
  GitBranch,
  Bot,
  X,
  Download,
  CheckCircle2,
  Maximize2,
  Minimize2,
  Loader2,
} from 'lucide-react'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import MindMapView from './MindMapView'
import { ingestDocumentSource, listStoredDocuments } from '../lib/docStore'
import { extractDocumentText } from '../lib/mindMapBuilder'

function getMindMapCacheKey(item) {
  return `offlearn_mindmap_v1_${item?.id || item?.name || item?.title || 'doc'}`
}

export default function ResourceViewerModal({
  item,
  onClose,
  onToggleReviewed,
  onAskAi,
  ollamaModel = 'qwen2.5:0.5b',
  geminiKey = '',
}) {
  const [tab, setTab] = useState('reader')
  const [expanded, setExpanded] = useState(false)
  const [ragDoc, setRagDoc] = useState(null)
  const [extracting, setExtracting] = useState(false)
  const [cachedMap, setCachedMap] = useState(null)

  const title = item?.name || item?.title || 'Uploaded Material'
  const course = item?.course || 'General'
  const isDoc = item?.kind === 'doc'

  useEffect(() => {
    if (!item) return
    setTab('reader')
    try {
      const raw = localStorage.getItem(getMindMapCacheKey(item))
      setCachedMap(raw ? JSON.parse(raw) : null)
    } catch {
      setCachedMap(null)
    }
  }, [item])

  const pdfBlob = useMemo(() => {
    if (!item || !isDoc || !(item.buffer instanceof ArrayBuffer)) return null
    return new Blob([item.buffer], { type: item.type || 'application/pdf' })
  }, [item, isDoc])

  const pdfUrl = useMemo(() => {
    if (!pdfBlob) return null
    return URL.createObjectURL(pdfBlob)
  }, [pdfBlob])

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl)
    }
  }, [pdfUrl])

  useEffect(() => {
    if (!item) {
      setRagDoc(null)
      return
    }
    let active = true

    async function loadOrIngest() {
      setExtracting(true)
      try {
        const rows = await listStoredDocuments()
        if (!active) return

        const match = (rows || []).find(
          (r) =>
            (item.id && r.id === item.id) ||
            (r.name && r.name.toLowerCase() === title.toLowerCase())
        )

        if (match?.hasSelectableText && match?.chunks?.length) {
          setRagDoc(match)
          return
        }

        const hasInlineText = Boolean(item.textPreview || item.body)
        if (hasInlineText || pdfBlob) {
          const ingested = await ingestDocumentSource({
            id: item.id,
            name: title,
            type: item.type || (pdfBlob ? 'application/pdf' : 'text/plain'),
            size: item.size,
            blob: pdfBlob || undefined,
            text: item.textPreview || item.body || '',
          })
          if (active && ingested) {
            setRagDoc(ingested)
            return
          }
        }

        if (active) setRagDoc(match || null)
      } catch {
        if (active) setRagDoc(null)
      } finally {
        if (active) setExtracting(false)
      }
    }

    loadOrIngest()
    return () => {
      active = false
    }
  }, [item, title, pdfBlob])

  const extractedText = useMemo(
    () => extractDocumentText(item, ragDoc),
    [item, ragDoc]
  )

  function handleCacheMindMap(nextMap) {
    setCachedMap(nextMap)
    if (!item) return
    try {
      localStorage.setItem(getMindMapCacheKey(item), JSON.stringify(nextMap))
    } catch {
      // Ignore quota errors
    }
  }

  function handleDownload() {
    if (!item) return
    let blob
    let filename = title
    if (pdfBlob) {
      blob = pdfBlob
    } else {
      blob = new Blob([extractedText || item.body || ''], {
        type: 'text/plain;charset=utf-8',
      })
      if (!filename.endsWith('.txt')) filename = `${filename}.txt`
    }
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!item) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        className={`flex flex-col overflow-hidden rounded-3xl border border-white/15 bg-navy-soft shadow-2xl transition-all ${
          expanded ? 'h-[96vh] w-[98vw]' : 'h-[86vh] w-full max-w-5xl'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="amber">{isDoc ? 'IndexedDB File' : 'Saved Note'}</Badge>
              <Badge variant="outline">{course}</Badge>
              {extracting && (
                <Badge variant="outline">
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" /> Extracting text
                </Badge>
              )}
              {item.size ? (
                <span className="text-xs text-muted">
                  {(item.size / (1024 * 1024)).toFixed(1)} MB
                </span>
              ) : null}
            </div>
            <h2 className="mt-1.5 truncate text-lg font-bold text-surface">{title}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-white/15 bg-navy p-1">
              <button
                type="button"
                onClick={() => setTab('reader')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === 'reader'
                    ? 'bg-amber text-navy'
                    : 'text-muted hover:text-surface'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" /> Reader
              </button>
              <button
                type="button"
                onClick={() => setTab('mindmap')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === 'mindmap'
                    ? 'bg-amber text-navy'
                    : 'text-muted hover:text-surface'
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" /> Mind Map
              </button>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onAskAi?.(title, extractedText.slice(0, 1800))}
            >
              <Bot className="h-3.5 w-3.5" /> Ask AI
            </Button>

            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              title={expanded ? 'Exit fullscreen' : 'Fullscreen'}
              className="cursor-pointer rounded-xl border border-white/15 p-2 text-muted hover:bg-white/10 hover:text-surface"
            >
              {expanded ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              title="Close"
              className="cursor-pointer rounded-xl border border-white/15 p-2 text-muted hover:bg-white/10 hover:text-surface"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {tab === 'reader' ? (
            pdfUrl ? (
              <iframe
                src={pdfUrl}
                title={title}
                className="h-full min-h-[60vh] w-full rounded-2xl border border-white/10 bg-navy"
              />
            ) : (
              <div className="whitespace-pre-wrap rounded-2xl border border-white/10 bg-navy/60 p-5 text-sm leading-relaxed text-surface/90">
                {extractedText || item.body || 'No readable text available for this file.'}
              </div>
            )
          ) : (
            <MindMapView
              title={title}
              text={extractedText}
              course={course}
              docItem={item}
              ragDoc={ragDoc}
              cachedMap={cachedMap}
              onCacheMindMap={handleCacheMindMap}
              onAskAi={onAskAi}
              ollamaModel={ollamaModel}
              geminiKey={geminiKey}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-6 py-4">
          <Button
            type="button"
            size="sm"
            variant={item.reviewed ? 'secondary' : 'outline'}
            onClick={() => onToggleReviewed?.(item)}
          >
            <CheckCircle2 className="h-4 w-4" />
            {item.reviewed ? 'Reviewed' : 'Mark as reviewed'}
          </Button>

          <div className="flex items-center gap-2.5">
            <Button type="button" size="sm" variant="outline" onClick={handleDownload}>
              <Download className="h-3.5 w-3.5" /> Download
            </Button>
            <Button type="button" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}