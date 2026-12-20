import { ArrowUpRight } from 'lucide-react'
import { VUMark } from './LandingPage'
import { pagePath } from './routes'
import type { WorkspacePage } from './WorkspaceSidebar'

export default function SiteFooter({ onNavigate }: { onNavigate: (page: WorkspacePage) => void }) {
  const groups: { title: string; links: { label: string; page: WorkspacePage }[] }[] = [
    { title: 'Explore', links: [
      { label: 'Find jobs', page: 'jobs' },
      { label: 'Find creators', page: 'talent' },
      { label: 'Commission board', page: 'commission-board' },
    ] },
    { title: 'About', links: [{ label: 'Using VUDesk', page: 'how' }, { label: 'Privacy Policy', page: 'privacy' }, { label: 'Terms of Service', page: 'terms' }, { label: 'Copyright reports', page: 'copyright' }] },
  ]
  function link(page: WorkspacePage, label: string) {
    return <a href={pagePath(page)} onClick={event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      onNavigate(page)
    }}>{label}<ArrowUpRight size={16} aria-hidden="true"/></a>
  }
  return <footer className="site-footer workspace-footer">
    <div className="footer-content">
      <div className="footer-main">
        <div className="footer-brand">
          <a href={pagePath('home')} aria-label="VUDesk home" onClick={event => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            onNavigate('home')
          }}><VUMark/><strong>VUDesk</strong></a>
          <p>Jobs and portfolios for the IMVU creative community.</p>
        </div>
        {groups.map(group => <nav key={group.title} aria-label={group.title}>
          <h2>{group.title}</h2>
          {group.links.map(item => <div key={item.page}>{link(item.page, item.label)}</div>)}
        </nav>)}
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} VUDesk</span>
        <span>Independent of IMVU. Adults 18+ only.</span>
      </div>
    </div>
  </footer>
}
