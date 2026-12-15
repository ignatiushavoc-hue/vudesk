import { ArrowRight } from 'lucide-react'
import Logo from './Logo'
import Button from './Button'

const links = [
  { label: 'Home', href: '#', active: true },
  { label: 'Discover', href: '#' },
  { label: 'Creators', href: '#' },
  { label: 'Using VUDesk', href: '#how-it-works' },
]

export default function Navbar() {
  return (
    <header className="navbar">
      <Logo />
      <nav className="navbar__links" aria-label="Primary">
        {links.map((link) => (
          <a
            key={link.label}
            href={link.href}
            aria-current={link.active ? 'page' : undefined}
          >
            {link.label}
          </a>
        ))}
      </nav>
      <div className="navbar__actions">
        <Button variant="outline">Sign in</Button>
        <Button icon={<ArrowRight size={15} strokeWidth={2.2} />}>
          Get Started
        </Button>
      </div>
    </header>
  )
}
