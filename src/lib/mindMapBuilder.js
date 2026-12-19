import { chunkToText } from './docQuizHelpers'

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'are', 'was',
  'were', 'been', 'have', 'has', 'had', 'using', 'used', 'based', 'chapter',
  'lecture', 'notes', 'page', 'slide', 'section', 'figure', 'table', 'where',
  'which', 'when', 'what', 'also', 'can', 'will', 'not', 'all', 'any',
])

function cleanLine(line = '') {
  return String(line).replace(/\s+/g, ' ').trim()
}

function stripTocDots(line = '') {
  return cleanLine(
    line
      .replace(/\.{2,}\s*\d+\s*$/, '')
      .replace(/\s+\d{1,3}$/, '')
  )
}

function parseTocEntries(rawText = '') {
  const lines = String(rawText || '')
    .split(/\r?\n|(?=\[Page\s+\d+\])/)
    .map(cleanLine)
    .filter(Boolean)

  const tocLike = lines.filter((l) =>
    /(\.{3,}\s*\d+|table of contents|contents|outline)/i.test(l)
  )
  if (tocLike.length < 3) return []

  const entries = []
  for (const line of lines) {
    if (/^(table of contents|contents|outline)$/i.test(line)) continue
    const pageMatch = line.match(/^(.*?)(?:\.{2,}|\s{2,})(\d{1,3})$/)
    const title = stripTocDots(pageMatch ? pageMatch[1] : line)
    const pageRef = pageMatch ? `p. ${pageMatch[2]}` : ''

    if (title.length >= 3 && title.length <= 95 && !/^page\s+\d+$/i.test(title)) {
      const depthMatch = title.match(/^(\d+(?:\.\d+){1,3})/)
      const level = depthMatch ? depthMatch[1].split('.').length : 1
      entries.push({ title, pageRef, level })
    }
    if (entries.length >= 24) break
  }

  return entries
}

function classifyHeader(line = '') {
  const cleaned = stripTocDots(line)
  if (cleaned.length < 3 || cleaned.length > 95) return null
  if (/[.!?]$/.test(cleaned) && cleaned.split(/\s+/).length > 8) return null

  const numbered = cleaned.match(/^(\d+(?:\.\d+)*)[).:\s-]+(.+)$/)
  if (numbered) {
    const level = numbered[1].split('.').length
    return { title: cleanLine(numbered[2]), level: Math.min(3, level), ref: `Sec ${numbered[1]}` }
  }

  if (/^(chapter|module|unit|part|section|lecture|topic)\s+\d+/i.test(cleaned)) {
    return { title: cleaned, level: 1, ref: 'Header' }
  }

  const letters = cleaned.replace(/[^A-Za-z]/g, '')
  if (letters.length >= 5 && letters === letters.toUpperCase() && cleaned.split(/\s+/).length <= 8) {
    return { title: cleaned, level: 1, ref: 'Heading' }
  }

  return null
}

function extractSentencesOrTerms(text = '', max = 4) {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map(cleanLine)
    .filter((s) => s.length >= 24 && s.length <= 200)

  if (sentences.length > 0) return sentences.slice(0, max)

  const words = (text.toLowerCase().match(/[a-z][a-z0-9_-]{3,}/g) || []).filter(
    (w) => !STOP_WORDS.has(w)
  )
  const freq = new Map()
  for (const w of words) freq.set(w, (freq.get(w) || 0) + 1)
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([w]) => `Term: ${w}`)
}

export function extractDocumentText(docItem, ragDoc) {
  const parts = []

  if (typeof ragDoc?.extractedText === 'string' && ragDoc.extractedText.trim().length > 80) {
    parts.push(ragDoc.extractedText.trim())
  } else if (ragDoc && Array.isArray(ragDoc.chunks) && ragDoc.chunks.length > 0) {
    ragDoc.chunks.forEach((ch, idx) => {
      const txt = cleanLine(chunkToText(ch))
      if (txt && txt !== '[object Object]') {
        parts.push(`[Chunk ${idx + 1}] ${txt}`)
      }
    })
  }

  if (parts.length === 0 && docItem?.textPreview) parts.push(cleanLine(docItem.textPreview))
  if (parts.length === 0 && docItem?.body) parts.push(cleanLine(docItem.body))

  return parts.join('\n\n')
}

export function buildContentMindMap({ title, course, docItem, ragDoc }) {
  const rawText = extractDocumentText(docItem, ragDoc)
  if (!rawText || rawText.length < 30) {
    return {
      mode: 'empty',
      root: title || 'Uploaded Material',
      course: course || 'General',
      branches: [],
    }
  }

  const tocEntries = parseTocEntries(rawText)
  const rawLines = rawText.split(/\r?\n/).map(cleanLine).filter(Boolean)

  // 1) If a Table of Contents exists, group entries into top-level branches + sub-nodes
  if (tocEntries.length >= 4) {
    const branches = []
    let current = null

    for (const entry of tocEntries) {
      if (entry.level === 1 || !current) {
        if (current) branches.push(current)
        current = {
          id: `toc-${branches.length + 1}`,
          title: entry.title,
          sourceRef: entry.pageRef || 'TOC',
          summary: '',
          children: [],
        }
      } else if (current.children.length < 6) {
        current.children.push({
          id: `${current.id}-c-${current.children.length + 1}`,
          label: entry.title,
          detail: entry.pageRef ? `${entry.title} (${entry.pageRef})` : entry.title,
          sourceRef: entry.pageRef || 'TOC',
        })
      }
      if (branches.length >= 10) break
    }
    if (current && branches.length < 10) branches.push(current)

    return {
      mode: 'toc',
      root: title || 'Uploaded Material',
      course: course || 'General',
      branches,
    }
  }

  // 2) Otherwise classify by headers/sections in the body text
  const sections = []
  let activePage = ''
  let current = { title: 'Overview & Scope', ref: 'Start', lines: [] }

  for (const line of rawLines) {
    const pageTag = line.match(/^\[Page\s+(\d+)\]/i)
    if (pageTag) activePage = `p. ${pageTag[1]}`
    const bodyLine = cleanLine(line.replace(/^\[Page\s+\d+\]\s*/i, ''))
    if (!bodyLine) continue

    const header = classifyHeader(bodyLine)
    if (header && header.level === 1 && current.lines.length >= 1) {
      sections.push(current)
      current = {
        title: header.title,
        ref: activePage || header.ref,
        lines: [],
      }
    } else if (header && header.level > 1) {
      current.lines.push(`__SUB__${header.title}${activePage ? ` (${activePage})` : ''}`)
    } else {
      current.lines.push(bodyLine)
    }
  }
  if (current.lines.length > 0) sections.push(current)

  // Fallback: split into up to 8 topical slices if no headers were detected
  let finalSections = sections
  if (sections.length <= 1) {
    const joined = rawLines.join(' ')
    const sliceSize = Math.max(240, Math.ceil(joined.length / 8))
    finalSections = []
    for (let i = 0; i < joined.length && finalSections.length < 8; i += sliceSize) {
      const piece = joined.slice(i, i + sliceSize)
      const label = piece.split(/\s+/).slice(0, 6).join(' ')
      finalSections.push({
        title: `${label}...`,
        ref: `Part ${finalSections.length + 1}`,
        lines: [piece],
      })
    }
  }

  const branches = finalSections.slice(0, 10).map((sec, i) => {
    const subHeaders = sec.lines
      .filter((l) => l.startsWith('__SUB__'))
      .map((l) => l.replace('__SUB__', ''))
      .slice(0, 4)

    const prose = sec.lines.filter((l) => !l.startsWith('__SUB__')).join(' ')
    const formulas = (prose.match(/[A-Za-z0-9_]+\s*=\s*[^.;,\n]{3,50}/g) || []).slice(0, 2)
    const keyPoints = extractSentencesOrTerms(prose, 4)

    const children = [
      ...subHeaders.map((h, idx) => ({
        id: `${i}-h-${idx}`,
        label: `Sub-header: ${h}`,
        detail: prose.slice(0, 280),
        sourceRef: sec.ref,
      })),
      ...formulas.map((eq, idx) => ({
        id: `${i}-f-${idx}`,
        label: `Formula: ${cleanLine(eq)}`,
        detail: prose.slice(0, 280),
        sourceRef: sec.ref,
      })),
      ...keyPoints.map((pt, idx) => ({
        id: `${i}-k-${idx}`,
        label: pt,
        detail: prose.slice(0, 280),
        sourceRef: sec.ref,
      })),
    ].slice(0, 6)

    return {
      id: `branch-${i}`,
      title: sec.title,
      sourceRef: sec.ref,
      summary: prose.slice(0, 180) + (prose.length > 180 ? '...' : ''),
      children,
    }
  })

  return {
    mode: sections.length > 1 ? 'headers' : 'extracted',
    root: title || 'Uploaded Material',
    course: course || 'General',
    branches,
  }
}

export function normalizeAiMindMap(rawJson, fallbackMap) {
  if (!rawJson || !Array.isArray(rawJson.branches) || rawJson.branches.length === 0) {
    return fallbackMap
  }
  return {
    mode: 'ai',
    root: cleanLine(rawJson.root || fallbackMap.root),
    course: fallbackMap.course,
    branches: rawJson.branches.slice(0, 10).map((b, i) => ({
      id: b.id || `ai-b-${i}`,
      title: cleanLine(b.title || `Topic ${i + 1}`),
      sourceRef: cleanLine(b.sourceRef || `AI Branch ${i + 1}`),
      summary: cleanLine(b.summary || ''),
      children: Array.isArray(b.children)
        ? b.children.slice(0, 6).map((c, j) => ({
            id: c.id || `ai-c-${i}-${j}`,
            label: cleanLine(typeof c === 'string' ? c : c.label || c.title || ''),
            detail: cleanLine(typeof c === 'object' ? c.detail || c.summary || '' : ''),
            sourceRef: cleanLine(typeof c === 'object' ? c.sourceRef || b.sourceRef || '' : ''),
          }))
        : [],
    })),
  }
}