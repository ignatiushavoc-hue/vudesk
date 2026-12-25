import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

export default function AccountDrawerPresence({ open, onClose, children }: {
  open: boolean
  onClose: () => void
  children: ReactNode
}) {
  const [present, setPresent] = useState(open)
  useEffect(() => {
    if (open) { setPresent(true); return }
    if (!present) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce), (min-width: 768px)').matches
    const timer = window.setTimeout(() => setPresent(false), reduced ? 0 : 280)
    return () => window.clearTimeout(timer)
  }, [open, present])

  if (!open && !present) return null
  return <div className={'auth-drawer-backdrop' + (open ? '' : ' is-closing')}
    inert={!open} aria-hidden={!open || undefined} onClick={onClose}>
    {children}
  </div>
}
