const OLLAMA_URL = 'http://localhost:11434/api/chat'
const DEFAULT_OLLAMA_MODEL = 'qwen2.5:0.5b'
const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function callOllama({
  model = DEFAULT_OLLAMA_MODEL,
  systemPrompt,
  prompt,
  timeoutMs = 90000,
}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: (model || DEFAULT_OLLAMA_MODEL).trim(),
        stream: false,
        keep_alive: '10m',
        options: {
          num_predict: 800,
        },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
      }),
    })
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`)
    const data = await res.json()
    const content = data?.message?.content?.trim()
    if (!content) throw new Error('Ollama returned an empty response.')
    return content
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Ollama timed out after ${Math.round(timeoutMs / 1000)}s.`)
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export async function callGemini({
  apiKey,
  model = DEFAULT_GEMINI_MODEL,
  systemPrompt,
  prompt,
  timeoutMs = 22000,
  retries = 1,
  retryDelayMs = 5000,
}) {
  const cleanKey = (apiKey || '').trim()
  if (!cleanKey) throw new Error('Gemini API key is not set.')
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Device is offline; Gemini fallback requires a connection.')
  }

  const activeModel = (model || DEFAULT_GEMINI_MODEL).trim()
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    activeModel
  )}:generateContent?key=${encodeURIComponent(cleanKey)}`

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
        }),
      })

      if (!res.ok) {
        let detail = ''
        try {
          const errData = await res.json()
          detail = errData?.error?.message || ''
        } catch {
          // Ignore JSON parse errors on non-JSON error responses
        }

        const isTemporary = res.status === 503 || res.status === 429
        if (isTemporary && attempt < retries) {
          clearTimeout(timer)
          await sleep(retryDelayMs)
          continue
        }

        throw new Error(
          detail
            ? `Gemini HTTP ${res.status} (${activeModel}): ${detail}`
            : `Gemini HTTP ${res.status} (${activeModel})`
        )
      }

      const data = await res.json()
      const parts = data?.candidates?.[0]?.content?.parts || []
      const text = parts.map((p) => p.text || '').join('').trim()
      if (!text) throw new Error('Gemini returned an empty response.')
      return text
    } finally {
      clearTimeout(timer)
    }
  }
}

export async function routeAiRequest({
  mode = 'auto', // 'auto' | 'ollama' | 'gemini'
  ollamaModel = DEFAULT_OLLAMA_MODEL,
  geminiKey = '',
  geminiModel = DEFAULT_GEMINI_MODEL,
  systemPrompt,
  prompt,
}) {
  if (mode === 'gemini') {
    const text = await callGemini({
      apiKey: geminiKey,
      model: geminiModel,
      systemPrompt,
      prompt,
    })
    return { text, provider: `Gemini API (${geminiModel})`, usedFallback: false }
  }

  try {
    const text = await callOllama({
      model: ollamaModel,
      systemPrompt,
      prompt,
    })
    return { text, provider: `Local Ollama (${ollamaModel})`, usedFallback: false }
  } catch (ollamaErr) {
    if (mode === 'ollama') {
      throw new Error(`Ollama unavailable: ${ollamaErr?.message || 'connection failed'}`)
    }
    const text = await callGemini({
      apiKey: geminiKey,
      model: geminiModel,
      systemPrompt,
      prompt,
    })
    return {
      text,
      provider: `Gemini API (${geminiModel}, fallback)`,
      usedFallback: true,
      ollamaError: ollamaErr?.message || '',
    }
  }
}