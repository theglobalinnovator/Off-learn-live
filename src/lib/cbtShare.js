const SHARED_CBT_PREFIX = 'offlearn_shared_cbt_'

export function generateShareCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = 'OFF-'
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

export function encodeCbtPayload(cbt) {
  const compact = {
    code: cbt.shareCode || generateShareCode(),
    title: cbt.title || 'Shared CBT',
    topic: cbt.topic || 'General',
    durationSeconds: Number(cbt.durationSeconds) || 300,
    questions: (cbt.questions || []).map((q) => ({
      p: q.prompt,
      o: q.options,
      a: q.answerIndex,
      e: q.savedExplanation || '',
    })),
  }
  const json = JSON.stringify(compact)
  const bytes = new TextEncoder().encode(json)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeCbtPayload(token = '') {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/')
    const normalized = padded + '='.repeat((4 - (padded.length % 4)) % 4)
    const binary = atob(normalized)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    const json = new TextDecoder().decode(bytes)
    const parsed = JSON.parse(json)
    if (!Array.isArray(parsed?.questions) || parsed.questions.length === 0) return null

    return {
      id: `shared-${Date.now()}`,
      shareCode: parsed.code || generateShareCode(),
      title: parsed.title || 'Shared CBT',
      topic: parsed.topic || 'Shared Practice',
      durationSeconds: Number(parsed.durationSeconds) || 300,
      questions: parsed.questions.map((q, idx) => ({
        id: `sq-${idx + 1}`,
        prompt: q.p || `Question ${idx + 1}`,
        options: Array.isArray(q.o) ? q.o.slice(0, 4) : ['A', 'B', 'C', 'D'],
        answerIndex: Number(q.a) || 0,
        savedExplanation: q.e || '',
      })),
    }
  } catch {
    return null
  }
}

export function buildCbtShareUrl(cbt) {
  if (typeof window === 'undefined') return ''
  const code = cbt.shareCode || generateShareCode()
  const payload = encodeCbtPayload({ ...cbt, shareCode: code })
  const url = new URL(`${window.location.origin}/dashboard/cbt`)
  url.searchParams.set('code', code)
  url.searchParams.set('cbt', payload)
  return url.toString()
}

export function saveSharedCbtLocally(cbt) {
  if (typeof localStorage === 'undefined' || !cbt?.shareCode) return
  try {
    localStorage.setItem(`${SHARED_CBT_PREFIX}${cbt.shareCode.toUpperCase()}`, JSON.stringify(cbt))
  } catch {
    // Ignore quota errors
  }
}

export function lookupSharedCbtLocally(code = '') {
  if (typeof localStorage === 'undefined' || !code) return null
  try {
    const raw = localStorage.getItem(`${SHARED_CBT_PREFIX}${code.trim().toUpperCase()}`)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}