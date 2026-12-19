export function chunkToText(chunk) {
  if (!chunk) return ''
  if (typeof chunk === 'string') return chunk
  if (typeof chunk === 'object') {
    return String(chunk.text ?? chunk.content ?? chunk.body ?? chunk.chunk ?? '')
  }
  return String(chunk)
}

export function matchDocsForCourse(storedDocs = [], courseTitle = '') {
  const needle = String(courseTitle || '').trim().toLowerCase()
  if (!needle) return []
  const tokens = needle.split(/\W+/).filter((t) => t.length >= 3)

  return (storedDocs || [])
    .filter((doc) => {
      const chunks = Array.isArray(doc?.chunks) ? doc.chunks : []
      const hasText = Boolean(doc?.hasSelectableText) && chunks.length > 0
      if (!hasText) return false

      const tag = String(doc.course || '').trim().toLowerCase()
      if (!tag || tag === 'general') return false
      if (tag.includes(needle) || needle.includes(tag)) return true

      const sample = chunks.slice(0, 3).map(chunkToText).join(' ').toLowerCase()
      const name = String(doc.name || '').toLowerCase()
      return name.includes(needle) || tokens.some((tok) => name.includes(tok) || sample.includes(tok))
    })
    .sort((a, b) => {
      const aTag = String(a.course || '').toLowerCase().includes(needle) ? 1 : 0
      const bTag = String(b.course || '').toLowerCase().includes(needle) ? 1 : 0
      return bTag - aTag
    })
}

function extractKeywordsFromText(text = '', limit = 5) {
  const stop = new Set([
    'which', 'where', 'there', 'their', 'about', 'would', 'could', 'should',
    'using', 'based', 'between', 'system', 'chapter', 'lecture', 'notes',
    'these', 'those', 'other', 'after', 'before', 'into', 'from', 'with',
    'object', 'page', 'project', 'offlearn',
  ])
  const counts = new Map()
  const words = String(text || '').toLowerCase().match(/[a-z][a-z0-9_-]{3,}/g) || []
  for (const w of words) {
    if (stop.has(w)) continue
    counts.set(w, (counts.get(w) || 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([w]) => w)
}

export function buildDynamicWrittenPrompts(
  storedDocs = [],
  fallbackPrompts = [],
  { allowDynamic = false } = {}
) {
  const fallback = (fallbackPrompts || []).map((p) => ({ ...p, isDynamic: false }))
  if (!allowDynamic) return fallback

  const indexed = (storedDocs || []).filter((d) => {
    const chunks = Array.isArray(d?.chunks) ? d.chunks : []
    const tag = String(d?.course || '').trim().toLowerCase()
    return Boolean(d?.hasSelectableText) && chunks.length > 0 && tag && tag !== 'general'
  })

  if (indexed.length === 0) return fallback

  const generated = []
  for (const doc of indexed.slice(0, 4)) {
    const firstChunk = chunkToText(doc.chunks[0]).replace(/\s+/g, ' ').trim()
    if (!firstChunk || firstChunk === '[object Object]') continue

    const sentences = firstChunk
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 40 && s.length <= 220)

    const anchor = sentences[0] || firstChunk.slice(0, 180)
    const keywords = extractKeywordsFromText(firstChunk, 5)

    generated.push({
      id: `doc-w-${doc.id}`,
      course: doc.course,
      topic: doc.name,
      prompt: `Based on "${doc.name}", explain the key concept behind: "${anchor}"`,
      keywords,
      modelAnswer: firstChunk.slice(0, 320),
      sourceRef: `${doc.name} #1`,
      isDynamic: true,
    })
  }

  return generated.length > 0 ? generated : fallback
}