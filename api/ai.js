export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    return res.status(500).json({ error: 'Missing OPENROUTER_API_KEY on server' })
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
    const prompt = String(body.prompt || '').trim().slice(0, 8000)
    const system = String(body.system || '').trim().slice(0, 2000)
    const jsonMode = Boolean(body.jsonMode)

    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' })
    }

    const messages = []
    if (system) messages.push({ role: 'system', content: system })
    messages.push({ role: 'user', content: prompt })

    const response = await fetch('[https://openrouter.ai/api/v1/chat/completions](https://openrouter.ai/api/v1/chat/completions)', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': req.headers.origin || '[https://vercel.app](https://vercel.app)',
        'X-Title': 'OffLearn',
      },
      body: JSON.stringify({
        model: process.env.QWEN_MODEL || 'qwen/qwen-2.5-72b-instruct',
        temperature: 0.2,
        messages,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    })

    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || 'Upstream Qwen request failed',
      })
    }

    const text = data?.choices?.[0]?.message?.content || ''
    return res.status(200).json({ text })
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'AI proxy error' })
  }
}