import { useEffect, useState } from 'react'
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
  const selected = options.find(option => option.value === value)?.label ?? value

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open])

  return <div className="themed-select">
    <button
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
      <button type="button" className="select-dismiss" aria-label="Close options" onClick={() => setOpen(false)}/>
      <div className="themed-select-menu" role="listbox" aria-label={ariaLabel}>
        {options.map(option => <button
          type="button"
          role="option"
          aria-selected={option.value === value}
          className={option.value === value ? 'themed-select-option selected' : 'themed-select-option'}
          key={option.value}
          onClick={() => { onChange(option.value); setOpen(false) }}
        >{option.label}</button>)}
      </div>
    </>}
  </div>
}
