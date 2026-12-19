import useOnlineStatus from '../hooks/useOnlineStatus'

export default function OnlineBadge() {
  const online = useOnlineStatus()

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
        online
          ? 'border-green/35 bg-navy-soft text-surface'
          : 'border-amber/40 bg-navy-soft text-amber'
      }`}
    >
      <span
        className={`h-2.5 w-2.5 rounded-full ${
          online
            ? 'bg-green shadow-[0_0_0_4px_rgba(63,191,138,0.2)]'
            : 'bg-amber shadow-[0_0_0_4px_rgba(255,183,3,0.22)]'
        }`}
      />
      <span>{online ? 'Online' : 'Offline mode'}</span>
    </span>
  )
}