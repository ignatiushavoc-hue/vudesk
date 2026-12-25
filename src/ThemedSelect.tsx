import { useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Check, ChevronRight } from 'lucide-react'

export type ThemedSelectOption = { value: string; label: string }

export default function ThemedSelect({
  value,
  onChange,
  options,
  ariaLabel,
  triggerId,
  disabled = false,
}: {
  value: string
  onChange: (value: string) => void
  options: ThemedSelectOption[]
  ariaLabel?: string
  triggerId?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const selected = options.find(option => option.value === value)?.label ?? value

  useLayoutEffect(() => {
    if (!open || !trigger.current || !menu.current) return
    const button = trigger.current
    const list = menu.current
    // A top-layer popover escapes scrolling dialog frames while remaining in the dialog DOM.
    if (typeof list.showPopover === 'function') list.showPopover()
    const place = () => {
      const rect = button.getBoundingClientRect()
      const viewport = window.visualViewport
      const top = viewport?.offsetTop ?? 0
      const left = viewport?.offsetLeft ?? 0
      const height = viewport?.height ?? window.innerHeight
      const width = viewport?.width ?? window.innerWidth
      const gap = 8
      const below = top + height - rect.bottom - gap - 8
      const above = rect.top - top - gap - 8
      const desired = Math.min(list.scrollHeight + 2, 320)
      const upward = below < desired && above > below
      const room = Math.max(0, upward ? above : below)
      const menuWidth = Math.min(Math.max(rect.width, 160), width - 16)
      list.style.width = `${menuWidth}px`
      list.style.maxHeight = `${Math.min(320, room)}px`
      list.style.left = `${Math.max(left + 8, Math.min(rect.left, left + width - menuWidth - 8))}px`
      list.style.top = upward ? 'auto' : `${rect.bottom + gap}px`
      list.style.bottom = upward ? `${window.innerHeight - rect.top + gap}px` : 'auto'
    }
    place()
    const selected = list.querySelector<HTMLButtonElement>('[aria-selected="true"]') ?? list.querySelector<HTMLButtonElement>('button')
    selected?.focus({ preventScroll: true })
    if (selected) list.scrollTop += selected.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - selected.offsetHeight) / 2
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !button.contains(event.target) && !list.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    window.visualViewport?.addEventListener('resize', place)
    window.visualViewport?.addEventListener('scroll', place)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      window.visualViewport?.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('scroll', place)
      if (typeof list.hidePopover === 'function' && list.matches(':popover-open')) list.hidePopover()
    }
  }, [open])

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      trigger.current?.focus()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    if (!open) { setOpen(true); return }
    const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
      (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next]?.focus()
  }

  return <div className="themed-select" onKeyDown={handleKeys} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <button
      ref={trigger}
      id={triggerId}
      type="button"
      className={open ? 'themed-select-trigger open' : 'themed-select-trigger'}
      aria-label={ariaLabel}
      aria-haspopup="listbox"
      aria-expanded={open}
      disabled={disabled}
      onClick={() => setOpen(current => !current)}
    >
      <span>{selected}</span>
      <ChevronRight size={14} className={open ? 'select-chevron expanded' : 'select-chevron'}/>
    </button>
    {open && <>
      <div ref={menu} popover="manual" className="themed-select-menu" role="listbox" aria-label={ariaLabel ?? selected}>
        {options.map(option => <button
          type="button"
          role="option"
          aria-selected={option.value === value}
          className={option.value === value ? 'themed-select-option selected' : 'themed-select-option'}
          key={option.value}
          onClick={() => { onChange(option.value); setOpen(false); trigger.current?.focus() }}
        ><span>{option.label}</span>{option.value === value && <Check size={16} aria-hidden="true"/>}</button>)}
      </div>
    </>}
  </div>
}
