import { DEFAULT_COURSES } from './storage'

const PACK_PREFIX = 'offlearn_packs_v1_'

export function loadUserPacks(username = 'guest') {
  try {
    return JSON.parse(localStorage.getItem(`${PACK_PREFIX}${username}`) || '[]')
  } catch {
    return []
  }
}

export function saveUserPacks(username = 'guest', packs) {
  localStorage.setItem(`${PACK_PREFIX}${username}`, JSON.stringify(packs))
}

export function mergeCoursesWithPacks(packs = []) {
  const byId = new Map(DEFAULT_COURSES.map((c) => [c.id, structuredClone(c)]))

  for (const pack of packs) {
    for (const incoming of pack.courses || []) {
      if (!incoming?.id || !incoming?.title) continue
      const existing = byId.get(incoming.id)
      if (!existing) {
        byId.set(incoming.id, structuredClone(incoming))
        continue
      }
      const topicMap = new Map(
        (existing.topics || []).map((t) => [t.id, structuredClone(t)])
      )
      for (const t of incoming.topics || []) {
        if (!t?.id) continue
        const prevTopic = topicMap.get(t.id)
        if (!prevTopic) {
          topicMap.set(t.id, structuredClone(t))
        } else {
          const qMap = new Map((prevTopic.questions || []).map((q) => [q.id, q]))
          for (const q of t.questions || []) {
            if (q?.id) qMap.set(q.id, q)
          }
          prevTopic.questions = Array.from(qMap.values())
          topicMap.set(t.id, prevTopic)
        }
      }
      existing.topics = Array.from(topicMap.values())
      byId.set(incoming.id, existing)
    }
  }

  return Array.from(byId.values())
}

export function parseAndValidatePack(rawText) {
  const parsed = JSON.parse(rawText)
  const courses = Array.isArray(parsed) ? parsed : parsed?.courses
  if (!Array.isArray(courses) || courses.length === 0) {
    throw new Error('Pack JSON must contain a non-empty "courses" array.')
  }
  return {
    id: parsed.id || `pack-${Date.now()}`,
    code: (parsed.code || 'CUSTOM-PACK').toUpperCase(),
    importedAt: new Date().toISOString(),
    courses,
  }
}

export function parseDocumentToSource(fileName, rawText) {
  const cleanText = (rawText || '').trim()
  if (!cleanText) {
    throw new Error('That document looks empty.')
  }
  const title = fileName.replace(/\.[^.]+$/, '') || 'Uploaded Document'
  return {
    id: `doc-${Date.now()}`,
    title,
    course: 'Uploaded Notes',
    body: cleanText.slice(0, 4000),
    sourceName: fileName,
    savedOffline: true,
  }
}

export function cacheExplanationIntoPack(
  username,
  { courseId, topicId, questionId, prompt, explanation }
) {
  const packs = loadUserPacks(username)
  const cachePackId = 'auto-cache-pack'
  let pack = packs.find((p) => p.id === cachePackId)
  if (!pack) {
    pack = { id: cachePackId, code: 'AUTO-CACHE', courses: [] }
    packs.push(pack)
  }

  let course = pack.courses.find((c) => c.id === courseId)
  if (!course) {
    course = {
      id: courseId || 'custom-course',
      title: courseId || 'Cached Q&A',
      topics: [],
    }
    pack.courses.push(course)
  }

  let topic = course.topics.find((t) => t.id === topicId)
  if (!topic) {
    topic = {
      id: topicId || 'cached-topic',
      title: topicId || 'Saved AI Walkthroughs',
      questions: [],
    }
    course.topics.push(topic)
  }

  const qId = questionId || `cached-${Date.now()}`
  const existingIdx = topic.questions.findIndex((q) => q.id === qId)
  const entry = {
    id: qId,
    prompt: prompt || 'Saved walkthrough',
    options: ['See saved walkthrough'],
    answerIndex: 0,
    savedExplanation: explanation,
  }

  if (existingIdx >= 0) topic.questions[existingIdx] = entry
  else topic.questions.push(entry)

  saveUserPacks(username, packs)
  return packs
}

export async function syncRemotePackJson(username, url = '/packs/courses.json') {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Pack sync failed (HTTP ${res.status})`)
  const text = await res.text()
  const pack = parseAndValidatePack(text)
  const packs = loadUserPacks(username).filter((p) => p.id !== pack.id)
  const next = [pack, ...packs]
  saveUserPacks(username, next)
  return { pack, packs: next }
}