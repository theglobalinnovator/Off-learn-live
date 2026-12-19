import { cn } from '../../lib/utils'

export function Badge({ className, variant = 'default', ...props }) {
  const variants = {
    default: 'border-white/15 bg-white/5 text-surface/80',
    amber: 'border-amber/30 bg-amber/15 text-amber',
    green: 'border-green/30 bg-green/15 text-green',
    coral: 'border-coral/30 bg-coral/15 text-coral',
  }

  return (
    <span
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold',
        variants[variant],
        className
      )}
      {...props}
    />
  )
}