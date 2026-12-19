import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Timer,
  Target,
  Flame,
  BookOpenCheck,
  ArrowRight,
  WifiOff,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Badge } from '../components/ui/badge'
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/card'

const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.42, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] },
  }),
}

const demoOptions = [
  { id: 'a', label: '2 A', correct: false },
  { id: 'b', label: '4 A', correct: true },
  { id: 'c', label: '6 A', correct: false },
]

export default function Home() {
  const [selected, setSelected] = useState('b')

  return (
    <div className="mx-auto w-full max-w-[1360px] px-6 pb-16 pt-8 lg:px-10 lg:pt-12">
      {/* Hero + Interactive Preview */}
      <section className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
        <motion.div initial="hidden" animate="visible" className="lg:col-span-6">
          <motion.div variants={fadeUp} custom={0} className="mb-4">
            <Badge variant="green" className="px-3.5 py-1.5 text-xs">
              <WifiOff className="h-3.5 w-3.5" />
              Offline-first PWA • Engineering CBT
            </Badge>
          </motion.div>

          <motion.h1
            variants={fadeUp}
            custom={1}
            className="text-4xl font-bold leading-[1.06] tracking-tight sm:text-5xl lg:text-[3.75rem]"
          >
            Study anywhere, even with <span className="text-amber">no signal</span>.
          </motion.h1>

          <motion.p
            variants={fadeUp}
            custom={2}
            className="mt-4 max-w-lg text-base leading-relaxed text-muted sm:text-lg"
          >
            Timed CBT practice, weak-topic detection, streaks, and saved explanations—all
            stored on your device.
          </motion.p>

          <motion.div variants={fadeUp} custom={3} className="mt-7 flex flex-wrap gap-3.5">
            <Link to="/signup">
              <Button variant="default" size="lg" className="px-6 py-3.5">
                Get started
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="outline" size="lg" className="px-6 py-3.5">
                Sign in
              </Button>
            </Link>
          </motion.div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-6"
        >
          <div className="rounded-3xl border border-white/12 bg-navy-soft/80 p-6 shadow-2xl shadow-black/30 backdrop-blur-md lg:p-7">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber">
                  Circuit Theory • Sample
                </p>
                <p className="mt-0.5 text-base font-bold text-surface">Question 3 of 8</p>
              </div>
              <Badge variant="coral">
                <Timer className="h-3.5 w-3.5" />
                04:12
              </Badge>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-surface/90 sm:text-[15px]">
              Two 6 Ω resistors are connected in parallel across a 12 V supply. What is the total
              current drawn?
            </p>

            <div className="mt-4 space-y-2.5">
              {demoOptions.map((opt) => {
                const isSelected = selected === opt.id
                const isCorrect = isSelected && opt.correct
                const isWrong = isSelected && !opt.correct
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelected(opt.id)}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-4 py-2.5 text-left text-sm font-semibold transition-all ${
                      isCorrect
                        ? 'border-green/50 bg-green/15 text-green'
                        : isWrong
                        ? 'border-coral/50 bg-coral/15 text-coral'
                        : 'border-white/10 bg-navy/55 text-surface/85 hover:border-white/25'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {isCorrect && <CheckCircle2 className="h-4 w-4" />}
                    {isWrong && <XCircle className="h-4 w-4" />}
                  </button>
                )
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={selected}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className="mt-4 rounded-2xl border border-amber/25 bg-amber/10 p-3.5 text-xs leading-relaxed text-surface/90 sm:text-sm"
              >
                <span className="font-semibold text-amber">Saved explanation: </span>
                Parallel resistance R = (6 × 6) / (6 + 6) = 3 Ω. By Ohm&apos;s law, I = 12 V / 3 Ω = 4 A.
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </section>

      {/* Asymmetrical Bento Grid */}
      <section className="mt-10 grid gap-5 lg:grid-cols-12" aria-label="Core features">
        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          custom={0}
          className="lg:col-span-7"
        >
          <Card className="h-full p-7">
            <CardHeader className="mb-0 gap-3">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber/15 text-amber">
                <Timer className="h-5 w-5" />
              </div>
              <CardTitle className="text-xl">Timed CBT &amp; instant review</CardTitle>
              <CardDescription className="text-sm sm:text-[15px]">
                Five core engineering courses with countdown timers, auto-marking, and a full
                review screen that works offline.
              </CardDescription>
            </CardHeader>
          </Card>
        </motion.div>

        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          custom={1}
          className="lg:col-span-5"
        >
          <Card className="h-full p-7">
            <CardHeader className="mb-0 gap-3">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-coral/15 text-coral">
                <Target className="h-5 w-5" />
              </div>
              <CardTitle className="text-xl">Weak-topic study plan</CardTitle>
              <CardDescription className="text-sm sm:text-[15px]">
                Flags low-scoring topics and adapts revision blocks around your exam date.
              </CardDescription>
            </CardHeader>
          </Card>
        </motion.div>

        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          custom={2}
          className="lg:col-span-5"
        >
          <Card className="h-full p-7">
            <CardHeader className="mb-0 gap-3">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-green/15 text-green">
                <Flame className="h-5 w-5" />
              </div>
              <CardTitle className="text-xl">Streaks &amp; badges</CardTitle>
              <CardDescription className="text-sm sm:text-[15px]">
                Track daily streaks, milestones, and weekly completion targets locally.
              </CardDescription>
            </CardHeader>
          </Card>
        </motion.div>

        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          custom={3}
          className="lg:col-span-7"
        >
          <Card className="h-full p-7">
            <CardHeader className="mb-0 gap-3">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-surface">
                <BookOpenCheck className="h-5 w-5" />
              </div>
              <CardTitle className="text-xl">Saved explanations &amp; offline notes</CardTitle>
              <CardDescription className="text-sm sm:text-[15px]">
                Pre-verified walkthroughs unlock after answering, paired with local notes and
                prototype class-pack codes.
              </CardDescription>
            </CardHeader>
          </Card>
        </motion.div>
      </section>

      <footer className="mt-10 flex flex-col gap-2 border-t border-white/10 pt-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>Prototype: accounts, scores, and saved explanations live only in this browser.</p>
        <p className="text-muted/70">Offlearn • Kwara AI Summit 2.0</p>
      </footer>
    </div>
  )
}