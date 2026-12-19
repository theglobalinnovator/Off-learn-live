const UNIT_HINTS = [
  /\b(V|mV|kV|A|mA|Ω|ohm|W|mW|kW|J|kJ|Hz|kHz|MHz|s|ms|min|h|m|cm|mm|kg|g|N|Pa|kPa|MPa|K|°C|mol|rad|deg)\b/i,
  /\b(volts?|amperes?|watts?|joules?|hertz|seconds?|meters?|kilograms?|newtons?|pascals?|kelvin)\b/i,
]

export function verifyExplanation(text = '', options = {}) {
  const clean = String(text || '').trim()
  const checks = []

  const nonEmpty = clean.length >= 20
  checks.push({
    id: 'non_empty',
    label: 'Non-empty explanation',
    passed: nonEmpty,
  })

  const hasUnits = UNIT_HINTS.some((re) => re.test(clean))
  checks.push({
    id: 'units_hint',
    label: 'Units/dimensions detected',
    passed: hasUnits,
  })

  let mcqMatch = null
  if (typeof options.expectedAnswer === 'string' && options.expectedAnswer.trim()) {
    const normalizedText = clean.toLowerCase()
    const normalizedAns = options.expectedAnswer.trim().toLowerCase()
    mcqMatch = normalizedText.includes(normalizedAns)
    checks.push({
      id: 'mcq_match',
      label: 'Matches saved answer key',
      passed: mcqMatch,
    })
  }

  const passedCount = checks.filter((c) => c.passed).length
  const status =
    !nonEmpty
      ? 'needs_review'
      : mcqMatch === false
        ? 'mismatch'
        : passedCount === checks.length
          ? 'verified_heuristics'
          : 'partial_check'

  return {
    status,
    checks,
    disclaimer:
      'Code checks formatting, units, and answer-key hints—verify multi-step engineering math manually.',
  }
}

export function extractAndVerifyMindMapJson(rawText = '', fallbackTitle = 'Study Mind Map') {
  const str = String(rawText || '').trim()
  const fenced = str.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1].trim() : str

  const firstBrace = candidate.indexOf('{')
  const lastBrace = candidate.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return { valid: false, data: null, error: 'No JSON object found in AI output.' }
  }

  try {
    const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1))
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.branches)) {
      return { valid: false, data: null, error: 'Missing branches array.' }
    }

    const branches = parsed.branches
      .map((b, idx) => {
        const rawChildren = Array.isArray(b?.children) ? b.children : []
        const rawPoints = Array.isArray(b?.points) ? b.points : []

        const children = (rawChildren.length > 0 ? rawChildren : rawPoints)
          .map((entry, j) => {
            if (typeof entry === 'string') {
              return {
                id: `c-${idx + 1}-${j + 1}`,
                label: entry.trim(),
                detail: String(b?.summary || '').trim(),
                sourceRef: String(b?.sourceRef || '').trim(),
              }
            }
            return {
              id: String(entry?.id || `c-${idx + 1}-${j + 1}`),
              label: String(entry?.label || entry?.title || '').trim(),
              detail: String(entry?.detail || entry?.summary || '').trim(),
              sourceRef: String(entry?.sourceRef || b?.sourceRef || '').trim(),
            }
          })
          .filter((c) => c.label.length > 0)
          .slice(0, 5)

        return {
          id: String(b?.id || `b-${idx + 1}`),
          title: String(b?.title || `Section ${idx + 1}`).trim(),
          sourceRef: String(b?.sourceRef || '').trim(),
          summary: String(b?.summary || '').trim(),
          points: children.map((c) => c.label),
          children,
        }
      })
      .filter((b) => b.title.length > 0)
      .slice(0, 6)

    if (branches.length === 0) {
      return { valid: false, data: null, error: 'Branches array was empty.' }
    }

    return {
      valid: true,
      data: {
        root: String(parsed.root || fallbackTitle).trim(),
        subtitle: String(parsed.subtitle || 'AI-generated mind map').trim(),
        branches,
      },
      error: '',
    }
  } catch (err) {
    return {
      valid: false,
      data: null,
      error: err?.message || 'Invalid JSON from model.',
    }
  }
}