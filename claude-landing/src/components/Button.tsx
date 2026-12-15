import type { ReactNode } from 'react'

type Variant = 'solid' | 'outline' | 'ghost'

interface ButtonProps {
  href?: string
  variant?: Variant
  block?: boolean
  children: ReactNode
  icon?: ReactNode
}

export default function Button({
  href = '#',
  variant = 'solid',
  block = false,
  children,
  icon,
}: ButtonProps) {
  const className = ['btn', `btn--${variant}`, block ? 'btn--block' : '']
    .filter(Boolean)
    .join(' ')

  return (
    <a className={className} href={href}>
      {children}
      {icon}
    </a>
  )
}
