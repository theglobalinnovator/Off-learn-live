const STATS_PREFIX = 'offlearn_stats_v1_'

export const DEFAULT_COURSES = [
  {
    id: 'circuits',
    title: 'Circuit Theory',
    topics: [
      {
        id: 'dc-analysis',
        title: 'DC Network Analysis',
        questions: [
          {
            id: 'ct-1',
            prompt: 'Two 6 Ω resistors in parallel across 12 V draw what total current?',
            options: ['2 A', '4 A', '6 A', '12 A'],
            answerIndex: 1,
            savedExplanation:
              'Equivalent resistance R = (6 × 6)/(6 + 6) = 3 Ω. By Ohm’s law, I = 12 / 3 = 4 A (saved walkthrough, verified).',
          },
          {
            id: 'ct-2',
            prompt: 'Kirchhoff’s Current Law is a direct statement of conservation of:',
            options: ['Energy', 'Charge', 'Momentum', 'Power'],
            answerIndex: 1,
            savedExplanation:
              'Algebraic sum of currents entering a node equals zero because charge cannot accumulate at a point.',
          },
        ],
      },
      {
        id: 'ac-basics',
        title: 'AC Phasors & Power',
        questions: [
          {
            id: 'ct-3',
            prompt: 'Power factor is defined as:',
            options: ['P / S', 'Q / S', 'S / P', 'R / X'],
            answerIndex: 0,
            savedExplanation: 'Power factor pf = cos(θ) = Real Power (P) / Apparent Power (S).',
          },
          {
            id: 'ct-4',
            prompt: 'In a purely capacitive AC circuit, current leads voltage by:',
            options: ['0°', '45°', '90°', '180°'],
            answerIndex: 2,
            savedExplanation: 'For i = C(dv/dt), a sinusoidal voltage yields a current leading by 90°.',
          },
        ],
      },
    ],
  },
  {
    id: 'maths',
    title: 'Engineering Maths',
    topics: [
      {
        id: 'odes',
        title: 'Differential Equations',
        questions: [
          {
            id: 'em-1',
            prompt: 'Integrating factor for dy/dx + 2y = e^x is:',
            options: ['e^x', 'e^{2x}', '2x', 'ln(x)'],
            answerIndex: 1,
            savedExplanation: 'μ(x) = exp(∫ 2 dx) = e^{2x}.',
          },
          {
            id: 'em-2',
            prompt: 'Laplace transform of 1 (for s > 0) is:',
            options: ['s', '1/s^2', '1/s', 'e^{-s}'],
            answerIndex: 2,
            savedExplanation: 'L{1} = ∫_0^∞ e^{-st} dt = 1/s for Re(s) > 0.',
          },
        ],
      },
      {
        id: 'matrices',
        title: 'Linear Algebra',
        questions: [
          {
            id: 'em-3',
            prompt: 'Determinant of [[3, 1], [2, 4]] is:',
            options: ['10', '14', '6', '2'],
            answerIndex: 0,
            savedExplanation: 'det = (3 × 4) − (1 × 2) = 12 − 2 = 10.',
          },
          {
            id: 'em-4',
            prompt: 'A square matrix A is invertible if and only if:',
            options: ['trace(A) = 0', 'det(A) ≠ 0', 'A = A^T', 'det(A) = 0'],
            answerIndex: 1,
            savedExplanation: 'Non-zero determinant guarantees a unique inverse.',
          },
        ],
      },
    ],
  },
  {
    id: 'thermo',
    title: 'Thermodynamics',
    topics: [
      {
        id: 'laws',
        title: 'Laws of Thermodynamics',
        questions: [
          {
            id: 'th-1',
            prompt: 'First law of thermodynamics expresses conservation of:',
            options: ['Entropy', 'Mass', 'Energy', 'Volume'],
            answerIndex: 2,
            savedExplanation: 'ΔU = Q − W (sign convention dependent).',
          },
          {
            id: 'th-2',
            prompt: 'Carnot efficiency between T_H and T_C (Kelvin) is:',
            options: ['T_C / T_H', '1 - T_C / T_H', '1 + T_C / T_H', 'T_H - T_C'],
            answerIndex: 1,
            savedExplanation: 'η_Carnot = 1 − (T_C / T_H) using absolute temperatures.',
          },
        ],
      },
      {
        id: 'cycles',
        title: 'Power Cycles',
        questions: [
          {
            id: 'th-3',
            prompt: 'Ideal Rankine cycle primarily models:',
            options: ['Gas turbines', 'Steam power plants', 'Diesel engines', 'Refrigerators'],
            answerIndex: 1,
            savedExplanation:
              'Rankine uses boiler, turbine, condenser, and pump with a working fluid like water/steam.',
          },
          {
            id: 'th-4',
            prompt: 'Isentropic process means:',
            options: ['Constant pressure', 'Constant temperature', 'Reversible & adiabatic', 'Zero work'],
            answerIndex: 2,
            savedExplanation: 'Entropy stays constant in a reversible adiabatic step.',
          },
        ],
      },
    ],
  },
  {
    id: 'prog',
    title: 'Intro to Programming',
    topics: [
      {
        id: 'complexity',
        title: 'Algorithms & Complexity',
        questions: [
          {
            id: 'pr-1',
            prompt: 'Worst-case time complexity of binary search on a sorted array of n items:',
            options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
            answerIndex: 1,
            savedExplanation: 'Search space halves each step, giving O(log n).',
          },
          {
            id: 'pr-2',
            prompt: 'Which data structure follows LIFO order?',
            options: ['Queue', 'Stack', 'Heap', 'Graph'],
            answerIndex: 1,
            savedExplanation: 'Last-In, First-Out is a stack.',
          },
        ],
      },
      {
        id: 'memory',
        title: 'Data & Execution',
        questions: [
          {
            id: 'pr-3',
            prompt: 'A pure function always:',
            options: [
              'Mutates globals',
              'Returns same output for same input',
              'Uses async/await',
              'Writes to disk',
            ],
            answerIndex: 1,
            savedExplanation: 'Deterministic output with no observable side effects.',
          },
          {
            id: 'pr-4',
            prompt: 'Hash table average lookup complexity is:',
            options: ['O(1)', 'O(n)', 'O(n^2)', 'O(log n)'],
            answerIndex: 0,
            savedExplanation: 'Direct bucket indexing gives O(1) average lookup.',
          },
        ],
      },
    ],
  },
  {
    id: 'gk',
    title: 'General Knowledge',
    topics: [
      {
        id: 'engineering-ethics',
        title: 'Engineering Practice',
        questions: [
          {
            id: 'gk-1',
            prompt: 'Primary duty of an engineer in safety-critical design is:',
            options: ['Lowest cost', 'Public safety & welfare', 'Fastest launch', 'Proprietary lock-in'],
            answerIndex: 1,
            savedExplanation: 'Codes of ethics place public health, safety, and welfare first.',
          },
          {
            id: 'gk-2',
            prompt: 'SI unit of electrical capacitance is:',
            options: ['Henry', 'Ohm', 'Farad', 'Weber'],
            answerIndex: 2,
            savedExplanation: '1 F = 1 C / V.',
          },
        ],
      },
      {
        id: 'research',
        title: 'Technical Literacy',
        questions: [
          {
            id: 'gk-3',
            prompt: 'Best practice before trusting an AI-generated calculation is:',
            options: ['Publish immediately', 'Verify with code/math', 'Ignore units', 'Hide the source'],
            answerIndex: 1,
            savedExplanation: 'Always verify outputs against deterministic checks.',
          },
          {
            id: 'gk-4',
            prompt: 'Offline-first PWAs rely primarily on:',
            options: [
              'Service workers & local cache',
              'Constant WebSockets',
              'Server-side sessions',
              'FTP uploads',
            ],
            answerIndex: 0,
            savedExplanation: 'App shell assets and study data are cached on-device.',
          },
        ],
      },
    ],
  },
]

const DEFAULT_STATS = {
  streakDays: 1,
  bestStreak: 1,
  lastStudyDate: null,
  points: 0,
  weeklyGoalTarget: 5,
  weeklyCompleted: 0,
  studyMinutesTotal: 0,
  reviewedCount: 0,
  aiQuestionsCount: 0,
  examDate: '2026-12-28',
  subscriptionPlan: 'student_free',
  claimedWeeklyRewardWeek: '',
  classrooms: [],
  completedTopics: {},
  customCbts: [],
  mistakes: [],
  attempts: [],
  topicAccuracy: {
    'DC Network Analysis': 50,
    'AC Phasors & Power': 75,
    'Differential Equations': 60,
    'Linear Algebra': 80,
    'Laws of Thermodynamics': 55,
    'Power Cycles': 70,
    'Algorithms & Complexity': 85,
    'Data & Execution': 75,
    'Engineering Practice': 90,
    'Technical Literacy': 80,
  },
  sources: [
    {
      id: 'src-1',
      title: 'KVL & KCL Quick Sheet',
      course: 'Circuit Theory',
      body: 'Sum of voltages around any closed loop = 0. Sum of currents at a node = 0.',
      reviewed: false,
      savedOffline: true,
    },
  ],
  unlockedPacks: [],
  schedule: [],
  outbox: [],
}

function cloneDefaultStats() {
  if (typeof structuredClone === 'function') {
    return structuredClone(DEFAULT_STATS)
  }
  return JSON.parse(JSON.stringify(DEFAULT_STATS))
}

export function createDefaultStats() {
  return cloneDefaultStats()
}

export function loadUserStats(username = 'guest') {
  const defaults = createDefaultStats()
  try {
    const raw = localStorage.getItem(`${STATS_PREFIX}${username}`)
    if (!raw) return defaults
    const parsed = JSON.parse(raw)
    const normalizedPlan =
      !parsed.subscriptionPlan || parsed.subscriptionPlan === 'free'
        ? 'student_free'
        : parsed.subscriptionPlan

    return {
      ...defaults,
      ...parsed,
      subscriptionPlan: normalizedPlan,
      claimedWeeklyRewardWeek:
        typeof parsed.claimedWeeklyRewardWeek === 'string'
          ? parsed.claimedWeeklyRewardWeek
          : '',
      classrooms: Array.isArray(parsed.classrooms) ? parsed.classrooms : [],
      completedTopics:
        parsed.completedTopics && typeof parsed.completedTopics === 'object'
          ? parsed.completedTopics
          : {},
      customCbts: Array.isArray(parsed.customCbts) ? parsed.customCbts : [],
      mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      topicAccuracy: {
        ...defaults.topicAccuracy,
        ...(parsed.topicAccuracy || {}),
      },
      sources: Array.isArray(parsed.sources) ? parsed.sources : defaults.sources,
      unlockedPacks: Array.isArray(parsed.unlockedPacks) ? parsed.unlockedPacks : [],
      schedule: Array.isArray(parsed.schedule) ? parsed.schedule : [],
      outbox: Array.isArray(parsed.outbox) ? parsed.outbox : [],
    }
  } catch {
    return defaults
  }
}

export function saveUserStats(username = 'guest', stats) {
  try {
    localStorage.setItem(`${STATS_PREFIX}${username}`, JSON.stringify(stats))
  } catch {
    // Ignore storage quota errors in restricted contexts
  }
}

export function computeBadges(stats = {}) {
  const attemptCount = stats.attempts?.length || 0
  const avgScore =
    attemptCount > 0
      ? Math.round(
          stats.attempts.reduce((acc, a) => acc + a.percent, 0) / attemptCount
        )
      : 0

  return [
    {
      id: 'first-step',
      title: 'First Signal-Free Run',
      desc: 'Completed at least 1 CBT attempt',
      unlocked: attemptCount >= 1,
    },
    {
      id: 'streak-3',
      title: '3-Day Streak',
      desc: 'Maintained a 3+ day study streak',
      unlocked: (stats.streakDays || 0) >= 3,
    },
    {
      id: 'pack-ready',
      title: 'Pack Collector',
      desc: 'Saved 2+ offline notes or unlocked a class pack',
      unlocked:
        (stats.sources?.length || 0) >= 2 || (stats.unlockedPacks?.length || 0) >= 1,
    },
    {
      id: 'sharp-mind',
      title: 'Verified 75%+',
      desc: 'Average CBT score of 75% or higher',
      unlocked: avgScore >= 75,
    },
  ]
}