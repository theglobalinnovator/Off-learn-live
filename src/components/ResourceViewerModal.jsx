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
  FileText,
  ExternalLink,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 backdrop-blur-sm sm:p-4">
      <div
        className={`flex flex-col overflow-hidden rounded-3xl border border-white/15 bg-navy-soft shadow-2xl transition-all ${
          expanded ? 'h-[96dvh] w-[98vw]' : 'h-[92dvh] w-full max-w-5xl sm:h-[86vh]'
        }`}
      >
        {/* Header: stacked cleanly on mobile, side-by-side on sm+ */}
        <div className="shrink-0 space-y-3 border-b border-white/10 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="amber" className="whitespace-nowrap">
                  {isDoc ? 'IndexedDB File' : 'Saved Note'}
                </Badge>
                <Badge variant="outline" className="whitespace-nowrap">
                  {course}
                </Badge>
                {extracting && (
                  <Badge variant="outline" className="whitespace-nowrap">
                    <Loader2 className="mr-1 h-3 w-3 animate-spin" /> Extracting text
                  </Badge>
                )}
                {item.size ? (
                  <span className="whitespace-nowrap text-xs text-muted">
                    {(item.size / (1024 * 1024)).toFixed(1)} MB
                  </span>
                ) : null}
              </div>
              <h2 className="break-words text-base font-bold leading-snug text-surface sm:truncate sm:text-lg">
                {title}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                title={expanded ? 'Exit fullscreen' : 'Fullscreen'}
                className="hidden cursor-pointer rounded-xl border border-white/15 p-2 text-muted hover:bg-white/10 hover:text-surface sm:inline-flex"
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

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex shrink-0 rounded-xl border border-white/15 bg-navy p-1">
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
              className="shrink-0"
              onClick={() => onAskAi?.(title, extractedText.slice(0, 1800))}
            >
              <Bot className="h-3.5 w-3.5" /> Ask AI
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {tab === 'reader' ? (
            pdfUrl ? (
              <div className="h-full min-h-[55vh] space-y-4">
                {/* Desktop inline PDF iframe */}
                <iframe
                  src={pdfUrl}
                  title={title}
                  className="hidden h-full min-h-[60vh] w-full rounded-2xl border border-white/10 bg-navy md:block"
                />

                {/* Mobile-friendly PDF fallback (avoids raw UUID blob placeholder) */}
                <div className="space-y-4 md:hidden">
                  <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-navy/70 p-6 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber/15 text-amber">
                      <FileText className="h-6 w-6" />
                    </div>
                    <div className="w-full min-w-0">
                      <p className="break-words text-sm font-bold text-surface">{title}</p>
                      <p className="mt-1 text-xs text-muted">
                        Mobile browsers don’t display PDFs inline. Open it in your phone’s PDF viewer or read the extracted text below.
                      </p>
                    </div>
                    <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
                      <a
                        href={pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber px-4 py-2.5 text-xs font-bold text-navy hover:opacity-90"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Open PDF
                      </a>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleDownload}
                      >
                        <Download className="h-3.5 w-3.5" /> Download PDF
                      </Button>
                    </div>
                  </div>

                  {extractedText && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-amber">
                        Extracted text preview (offline)
                      </p>
                      <div className="whitespace-pre-wrap break-words rounded-2xl border border-white/10 bg-navy/60 p-4 text-xs leading-relaxed text-surface/90">
                        {extractedText}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="whitespace-pre-wrap break-words rounded-2xl border border-white/10 bg-navy/60 p-4 text-sm leading-relaxed text-surface/90 sm:p-5">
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

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-white/10 px-4 py-3.5 sm:px-6 sm:py-4">
          <Button
            type="button"
            size="sm"
            variant={item.reviewed ? 'secondary' : 'outline'}
            onClick={() => onToggleReviewed?.(item)}
          >
            <CheckCircle2 className="h-4 w-4" />
            {item.reviewed ? 'Reviewed' : 'Mark as reviewed'}
          </Button>

          <div className="flex items-center gap-2">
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