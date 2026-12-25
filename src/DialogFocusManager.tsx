import { useEffect } from 'react'

// Shared keyboard handling for dialogs rendered by the existing feature screens.
export default function DialogFocusManager() {
  useEffect(() => {
    const selector = '[role="dialog"][aria-modal="true"]'
    const focusable = 'a[href], button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    let current: HTMLElement | null = null
    const previous = new Map<HTMLElement, HTMLElement | null>()
    const visibleItems = (dialog: HTMLElement) => Array.from(dialog.querySelectorAll<HTMLElement>(focusable))
      .filter(element => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden')

    const sync = () => {
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(element => element.getClientRects().length > 0)
      const next = dialogs.at(-1) ?? null
      if (next === current) return
      const old = current
      current = next
      if (old && !dialogs.includes(old)) {
        const opener = previous.get(old)
        previous.delete(old)
        if (opener?.isConnected && (!next || next.contains(opener))) { opener.focus({ preventScroll: true }); return }
      }
      if (next) {
        if (!previous.has(next)) previous.set(next, document.activeElement instanceof HTMLElement ? document.activeElement : null)
        if (!next.contains(document.activeElement)) {
          const first = visibleItems(next)[0]
          if (first) first.focus({ preventScroll: true })
          else { next.tabIndex = -1; next.focus({ preventScroll: true }) }
        }
      }
    }
    const observer = new MutationObserver(records => {
      if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node =>
        node instanceof Element && (node.matches(selector) || node.querySelector(selector))))) sync()
    })
    observer.observe(document.body, { childList: true, subtree: true })
    const keydown = (event: KeyboardEvent) => {
      if (!current) return
      if (event.key === 'Escape') {
        if (current.querySelector('.themed-select-menu')) return
        const close = current.querySelector<HTMLButtonElement>('button[aria-label^="Close"], button.detail-close, button.message-delete-cancel')
        if (close && !close.disabled) { event.preventDefault(); close.click() }
      }
      if (event.key !== 'Tab') return
      const items = visibleItems(current)
      if (!items.length) { event.preventDefault(); current.focus(); return }
      if (event.shiftKey && (document.activeElement === items[0] || !current.contains(document.activeElement))) {
        event.preventDefault(); items.at(-1)?.focus()
      } else if (!event.shiftKey && (document.activeElement === items.at(-1) || !current.contains(document.activeElement))) {
        event.preventDefault(); items[0].focus()
      }
    }
    document.addEventListener('keydown', keydown, true)
    sync()
    return () => { observer.disconnect(); document.removeEventListener('keydown', keydown, true) }
  }, [])
  return null
}
