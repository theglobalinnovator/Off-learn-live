export async function generateAiText({
  prompt,
  system = '',
  jsonMode = false,
  timeoutMs = 12000,
}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  const preferLocal =
    import.meta.env?.DEV || import.meta.env?.VITE_USE_LOCAL_OLLAMA === 'true'

  try {
    if (preferLocal) {
      try {
        const baseUrl = import.meta.env?.VITE_OLLAMA_URL || 'http://localhost:11434'
        const model = import.meta.env?.VITE_OLLAMA_MODEL || 'qwen2.5:0.5b'
        const fullPrompt = system ? `${system}\n\n${prompt}` : prompt

        const res = await fetch(`${baseUrl}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            model,
            prompt: fullPrompt,
            stream: false,
            options: { temperature: 0.2 },
          }),
        })
        if (res.ok) {
          const data = await res.json()
          if (data?.response) return { text: data.response, source: 'ollama-local' }
        }
      } catch {
        // Fall through to hosted /api/ai when online
      }
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { text: '', source: 'offline' }
    }

    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ prompt, system, jsonMode }),
    })
    if (!res.ok) return { text: '', source: 'fallback' }

    const data = await res.json()
    return { text: data?.text || '', source: data?.text ? 'qwen-cloud' : 'fallback' }
  } catch {
    return { text: '', source: 'fallback' }
  } finally {
    clearTimeout(timer)
  }
}