import { VUMark } from './LandingPage'
import { pagePath } from './routes'
import type { WorkspacePage } from './WorkspaceSidebar'

export default function SiteFooter({ onNavigate }: { onNavigate: (page: WorkspacePage) => void }) {
  function link(page: WorkspacePage, label: string) {
    return <a href={pagePath(page)} onClick={event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      onNavigate(page)
    }}>{label}</a>
  }
  return <footer className="site-footer workspace-footer minimal-footer">
    <div className="minimal-footer-inner">
      <div className="minimal-footer-brand"><VUMark/><span>© {new Date().getFullYear()} VUDesk</span></div>
      <nav aria-label="Legal">{link('privacy', 'Privacy')}{link('terms', 'Terms')}{link('copyright', 'Copyright')}</nav>
    </div>
  </footer>
}
