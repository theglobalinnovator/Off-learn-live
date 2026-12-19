import { cva } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:pointer-events-none active:translate-y-0',
  {
    variants: {
      variant: {
        default: 'bg-amber text-navy shadow-lg shadow-amber/20 hover:bg-[#ffc633] hover:-translate-y-0.5',
        outline: 'border border-white/15 bg-navy-soft/60 text-surface hover:bg-navy-soft hover:border-amber/40 hover:-translate-y-0.5',
        ghost: 'bg-transparent text-surface hover:bg-white/10',
      },
      size: {
        default: 'px-5 py-3 text-sm sm:text-base',
        sm: 'px-3.5 py-2 text-sm',
        lg: 'px-6 py-3.5 text-base',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

export function Button({ className, variant, size, ...props }) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}