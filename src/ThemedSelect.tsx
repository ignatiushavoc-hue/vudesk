import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { ChevronRight } from 'lucide-react'

export type ThemedSelectOption = { value: string; label: string }

export default function ThemedSelect({
  value,
  onChange,
  options,
  ariaLabel,
  disabled = false,
}: {
  value: string
  onChange: (value: string) => void
  options: ThemedSelectOption[]
  ariaLabel?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const selected = options.find(option => option.value === value)?.label ?? value

  useEffect(() => {
    if (open) (menu.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]') ??
      menu.current?.querySelector<HTMLButtonElement>('button'))?.focus()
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
      <button type="button" className="select-dismiss" tabIndex={-1} aria-hidden="true" onClick={() => setOpen(false)}/>
      <div ref={menu} className="themed-select-menu" role="listbox" aria-label={ariaLabel ?? selected}>
        {options.map(option => <button
          type="button"
          role="option"
          aria-selected={option.value === value}
          className={option.value === value ? 'themed-select-option selected' : 'themed-select-option'}
          key={option.value}
          onClick={() => { onChange(option.value); setOpen(false); trigger.current?.focus() }}
        >{option.label}</button>)}
      </div>
    </>}
  </div>
}
