import * as docStore from './docStore'
import { chunkToText, matchDocsForCourse } from './docQuizHelpers'
import { generateAiText } from './aiClient'

const ALLOWED_KINDS = new Set(['title', 'box', 'bullets', 'formula'])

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
  if (Array.isArray(material.chunks) && material.chunks.length > 0) {
    return material.chunks.map((c) => c?.text || '').filter(Boolean).join(' ')
  }
  return ''
}

function cleanExcerptLine(line = '') {
  return String(line || '')
    .replace(/\[[^\]]*#\d+\]/g, ' ')
    .replace(/\[Page \d+\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function trimToWordBoundary(text = '', maxLen = 110) {
  const clean = cleanExcerptLine(text)
  if (clean.length <= maxLen) return clean
  const cut = clean.slice(0, maxLen)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > 24 ? cut.slice(0, lastSpace) : cut).trim() + '…'
}

function pickBalancedSentences(rawContext = '') {
  const rawParts = cleanExcerptLine(rawContext)
    .split(/(?<=[.!?])\s+|\s+-\s+|\s+•\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 28 && !/^(page \d+|slide \d+)$/i.test(s))

  const picked = []
  const seenKeys = new Set()

  for (const part of rawParts) {
    const firstWord = part.split(/\s+/)[0] || ''
    if (
      /^[a-z]{1,5}$/.test(firstWord) &&
      !/^(is|are|was|were|in|on|of|to|for|by|an|as|at|or|if)$/i.test(firstWord)
    ) {
      continue
    }
    const key = part.toLowerCase().replace(/[^a-z0-9]+/g, ' ').slice(0, 48)
    if (seenKeys.has(key)) continue
    seenKeys.add(key)
    picked.push(part)
    if (picked.length >= 6) break
  }

  return picked
}

function findMatchingRagDocs(material, ragDocs = []) {
  const id = material?.id
  const rawName = String(material?.name || material?.title || '').trim()
  const lowerName = rawName.toLowerCase()
  const baseName = lowerName.replace(/\.(pdf|txt|md|csv|docx?)$/i, '')

  const exact = (ragDocs || []).filter((d) => {
    if (!d) return false
    if (id && d.id === id) return true
    const dName = String(d.name || d.title || '').trim().toLowerCase()
    if (!dName) return false
    if (lowerName && (dName === lowerName || d.id?.startsWith(`${lowerName}-`))) {
      return true
    }
    return Boolean(baseName && dName.includes(baseName))
  })

  if (exact.length > 0) return exact

  const courseMatches = matchDocsForCourse(ragDocs || [], rawName)
  return courseMatches.length > 0 ? courseMatches : []
}

async function resolveGroundedText(material, ragDocs = [], concept = '') {
  const title = String(material?.name || material?.title || 'Uploaded Document').trim()
  const query = `${concept || ''} ${title}`.trim()
  let matches = findMatchingRagDocs(material, ragDocs)

  const hasIndexedText = matches.some(
    (d) =>
      d?.hasSelectableText ||
      (Array.isArray(d?.chunks) && d.chunks.length > 0) ||
      Boolean(d?.extractedText?.trim())
  )

  if (!hasIndexedText && typeof docStore.ingestDocumentSource === 'function') {
    const raw = material?.raw || material
    const blob =
      raw?.blob instanceof Blob
        ? raw.blob
        : raw?.buffer instanceof ArrayBuffer
          ? new Blob([raw.buffer], { type: raw.type || 'application/pdf' })
          : null

    if (blob || raw?.text || raw?.textPreview) {
      try {
        const ingested = await docStore.ingestDocumentSource({
          id: raw?.id,
          name: raw?.name || title,
          type: raw?.type || 'application/pdf',
          size: raw?.size,
          blob,
          text: raw?.text || raw?.textPreview || '',
        })
        if (ingested) matches = [ingested, ...matches]
      } catch {
        // Ignore extraction errors and fall back to whatever text exists
      }
    }
  }

  const pool = matches.length > 0 ? matches : ragDocs || []
  let excerptsText = ''
  let usedDocName = title
  let hasSelectableText = false

  if (typeof docStore.retrieveRelevantChunks === 'function' && pool.length > 0) {
    const chunks = docStore.retrieveRelevantChunks(pool, query, 5)
    const valid = chunks.filter((c) => c?.text && c.text.trim())
    if (valid.length > 0) {
      hasSelectableText = true
      usedDocName = valid[0].docName || title
      excerptsText = valid
        .map((c) => `[${c.docName || title} #${c.chunkIndex ?? 0}] ${c.text}`)
        .join('\n---\n')
    }
  }

  if (!excerptsText) {
    for (const doc of matches) {
      const candidate = extractTextFromMaterial(doc)
      if (candidate.trim()) {
        hasSelectableText = true
        usedDocName = doc.name || title
        excerptsText = candidate
        break
      }
    }
  }

  if (!excerptsText) {
    const localText = extractTextFromMaterial(material)
    if (localText.trim()) {
      hasSelectableText = true
      excerptsText = localText
    }
  }

  return {
    title,
    usedDocName,
    hasSelectableText,
    context: excerptsText.slice(0, 2800),
  }
}

export function buildBoardStepsFromDoc(material, customConcept = '', grounded = null) {
  const sourceName =
    grounded?.usedDocName || material?.name || material?.title || 'Uploaded Document'
  const rawContext = grounded?.context || extractTextFromMaterial(material)
  const sentences = pickBalancedSentences(rawContext)

  if (sentences.length === 0) {
    return [
      {
        id: 's1',
        kind: 'title',
        caption: `No selectable text extracted from ${sourceName}.`,
        text: trimToWordBoundary(customConcept || sourceName, 64),
        sub: `Source: ${sourceName}`,
      },
      {
        id: 's2',
        kind: 'box',
        caption: 'Board needs selectable text to build a balanced breakdown.',
        label: 'EXTRACTION NOTICE',
        text: 'Scanned or image-only PDF: add a short note or run OCR, then click Draw board.',
      },
      {
        id: 's3',
        kind: 'bullets',
        caption: 'Next steps to ground this board.',
        items: [
          'Open the document viewer to verify whether text was indexed.',
          'Paste key lecture headings into Sources as a quick note.',
          'Click AI for a direct walkthrough of the file.',
        ],
      },
      {
        id: 's4',
        kind: 'formula',
        caption: 'Pipeline status.',
        text: 'Source Text  --->  Structured Steps  --->  Board Ready',
      },
    ]
  }

  const titleText = customConcept.trim()
    ? trimToWordBoundary(customConcept.trim(), 64)
    : trimToWordBoundary(sourceName.replace(/\.(pdf|txt|md|csv|docx?)$/i, ''), 64)

  const keyIdea = trimToWordBoundary(sentences[0], 130)
  const bulletPool = sentences.slice(1)
  const bullets = (bulletPool.length > 0 ? bulletPool : sentences)
    .slice(0, 3)
    .map((s) => trimToWordBoundary(s, 96))

  const shortTopic = trimToWordBoundary(customConcept.trim() || titleText, 34)
  const formulaLine = `${shortTopic}  --->  Core Mechanism  --->  Exam Check`

  return [
    {
      id: 's1',
      kind: 'title',
      caption: `Framing ${titleText} from ${sourceName}.`,
      text: titleText,
      sub: `Source: ${sourceName}`,
    },
    {
      id: 's2',
      kind: 'box',
      caption: 'Core takeaway extracted from your uploaded document.',
      label: 'KEY IDEA',
      text: keyIdea,
    },
    {
      id: 's3',
      kind: 'bullets',
      caption: 'Distinct supporting points from the document.',
      items: bullets,
    },
    {
      id: 's4',
      kind: 'formula',
      caption: 'Quick mental model for revision.',
      text: formulaLine,
    },
  ]
}

function parseBoardJson(rawContent, material, concept, grounded) {
  if (!rawContent || typeof rawContent !== 'string') return null
  const cleaned = rawContent
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim()

  const match = cleaned.match(/\[[\s\S]*\]/)
  if (!match) return null

  const parsed = JSON.parse(match[0])
  if (!Array.isArray(parsed) || parsed.length === 0) return null

  const title =
    grounded?.usedDocName || material?.name || material?.title || 'Uploaded Document'
  const normalized = parsed.slice(0, 6).map((item, idx) => {
    const kind = ALLOWED_KINDS.has(item?.kind) ? item.kind : 'bullets'
    if (kind === 'title') {
      return {
        id: `ai-${idx + 1}`,
        kind: 'title',
        caption: String(item.caption || `Framing ${concept || title}.`),
        text: trimToWordBoundary(item.text || concept || title, 68),
        sub: String(item.sub || `Source: ${title}`).slice(0, 90),
      }
    }
    if (kind === 'box') {
      return {
        id: `ai-${idx + 1}`,
        kind: 'box',
        caption: String(item.caption || 'Key concept box.'),
        label: String(item.label || 'KEY IDEA').slice(0, 24),
        text: trimToWordBoundary(item.text || '', 135),
      }
    }
    if (kind === 'formula') {
      return {
        id: `ai-${idx + 1}`,
        kind: 'formula',
        caption: String(item.caption || 'Key relationship.'),
        text: trimToWordBoundary(item.text || '', 96),
      }
    }
    const items = Array.isArray(item.items)
      ? item.items
          .map((x) => trimToWordBoundary(x, 100))
          .filter(Boolean)
          .slice(0, 3)
      : [trimToWordBoundary(chunkToText(item.text), 100)].filter(Boolean)
    return {
      id: `ai-${idx + 1}`,
      kind: 'bullets',
      caption: String(item.caption || 'Supporting board points.'),
      items: items.length ? items : ['Review source excerpt.'],
    }
  })

  return normalized.length ? normalized : null
}

export async function generateAiBoardSteps({
  material,
  ragDocs = [],
  concept = '',
  timeoutMs = 8000,
}) {
  const grounded = await resolveGroundedText(material, ragDocs, concept)
  const fallbackSteps = buildBoardStepsFromDoc(material, concept, grounded)

  if (!grounded.hasSelectableText || !grounded.context) {
    return {
      steps: fallbackSteps,
      source: 'fallback',
      provider: 'none',
      excerpts: [],
      hasSelectableText: false,
    }
  }

  const prompt = [
    'Return ONLY a valid JSON array (no markdown) of 4 whiteboard steps explaining the concept strictly from the provided document excerpts.',
    'Allowed step shapes:',
    '{"kind":"title","text":"...","sub":"...","caption":"..."}',
    '{"kind":"box","label":"KEY IDEA","text":"...","caption":"..."}',
    '{"kind":"bullets","items":["...","..."],"caption":"..."}',
    '{"kind":"formula","text":"...","caption":"..."}',
    `Document: ${grounded.usedDocName}`,
    `Requested concept: ${concept || 'Main takeaway'}`,
    `Grounded excerpts:\n${grounded.context}`,
  ].join('\n')

  const { text: raw, source: provider } = await generateAiText({
    system:
      'Return ONLY a valid JSON array (no markdown) of 4 whiteboard steps grounded strictly in the provided excerpts.',
    prompt,
    jsonMode: false,
    timeoutMs,
  })

  const parsed = parseBoardJson(raw, material, concept, grounded)
  return {
    steps: parsed || fallbackSteps,
    source: parsed ? 'ai' : 'fallback',
    provider: parsed ? provider : 'fallback',
    excerpts: grounded.context.split('\n---\n').slice(0, 3),
    hasSelectableText: true,
  }
}