import { useState } from 'react'
import { Crown, Sparkles, CheckCircle2, Info } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription } from './ui/card'
import { Badge } from './ui/badge'
import { Button } from './ui/button'

export const SUBSCRIPTION_PLANS = [
  {
    id: 'student_free',
    audience: 'Students',
    name: 'Free core',
    price: '₦0',
    unit: 'always free',
    tag: 'Default',
    perks: [
      'Offline study, CBT, topic map, and study plan',
      'Local storage & streak tracking',
      'Live AI explanations as a connected extra',
    ],
  },
  {
    id: 'class_packs',
    audience: 'Class Reps',
    name: 'Class packs',
    price: 'Fee / ₦500',
    unit: 'per student / semester',
    tag: 'Seat-limited',
    perks: [
      'Upload lecturer materials (with permission)',
      'Share a seat-limited class code',
      'Cohort Q&A and shared pack access',
    ],
  },
  {
    id: 'sponsors_schools',
    audience: 'Partners',
    name: 'Sponsors & schools',
    price: '₦800',
    unit: 'per student / semester (₦700 for 50+ depts)',
    tag: 'Scale tier',
    perks: [
      'Department-wide sponsorship & institutional rollouts',
      '₦700 / student / semester for departments of 50+',
      'Weekly data bundles for each class top 3 (planned)',
    ],
  },
]

export default function SubscriptionSection({ stats, onSelectPlan }) {
  const [statusMsg, setStatusMsg] = useState('')
  const activePlan = stats?.subscriptionPlan || 'student_free'

  const activePlanObj =
    SUBSCRIPTION_PLANS.find((p) => p.id === activePlan) || SUBSCRIPTION_PLANS[0]

  return (
    <div className="space-y-6">
      <Card className="p-7">
        <CardHeader className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber">
                Business Model • Proposed
              </p>
              <CardTitle className="mt-1 flex items-center gap-2 text-2xl">
                <Crown className="h-5 w-5 text-amber" /> Free for students, paid by those who scale it
              </CardTitle>
              <CardDescription>
                Prototype selection stored locally—connect billing or sponsor invoicing for live checkout.
              </CardDescription>
            </div>
            <Badge variant="amber">
              <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
              Active: {activePlanObj.name}
            </Badge>
          </div>
        </CardHeader>

        {statusMsg && (
          <p className="mb-4 rounded-xl border border-green/30 bg-green/10 px-4 py-2.5 text-xs font-semibold text-green">
            {statusMsg}
          </p>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isCurrent = activePlan === plan.id
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between gap-5 rounded-2xl border p-5 ${
                  isCurrent
                    ? 'border-amber bg-amber/10'
                    : 'border-white/10 bg-navy/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-amber">
                      {plan.audience}
                    </span>
                    <Badge variant={isCurrent ? 'amber' : 'outline'}>{plan.tag}</Badge>
                  </div>
                  <h3 className="mt-1.5 text-lg font-bold text-surface">{plan.name}</h3>
                  <p className="mt-2 font-display text-2xl font-bold text-amber">
                    {plan.price}
                  </p>
                  <p className="text-xs text-muted">{plan.unit}</p>

                  <ul className="mt-4 space-y-2 text-xs text-muted">
                    {plan.perks.map((perk) => (
                      <li key={perk} className="flex items-start gap-1.5">
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={isCurrent ? 'outline' : 'default'}
                  onClick={() => {
                    onSelectPlan?.(plan.id)
                    setStatusMsg(`Selected "${plan.name}" (${plan.audience}) in local state.`)
                  }}
                >
                  {isCurrent ? 'Active tier' : `Select ${plan.name}`}
                </Button>
              </div>
            )
          })}
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-white/10 bg-navy/45 p-4 text-xs text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
          <p>
            Pricing is a hypothesis to validate with students and class reps. Class reps upload with the lecturer&apos;s permission.
          </p>
        </div>
      </Card>
    </div>
  )
}