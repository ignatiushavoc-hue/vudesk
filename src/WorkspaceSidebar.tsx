import { Bell, BriefcaseBusiness, CircleHelp, Compass, FileText, FolderOpen, Home, LogIn, Menu, MessageCircle, PanelLeftClose, Plus, Settings, ShieldCheck, UserRound, UsersRound, Wallet, X } from 'lucide-react'
import { VUMark } from './LandingPage'
import { pagePath } from './routes'
import DefaultAvatar from './DefaultAvatar'

export type WorkspacePage = 'home' | 'jobs' | 'talent' | 'how' | 'applications' | 'messages' | 'commissions' | 'commission-board' | 'moderation' | 'portfolio' | 'my-jobs' | 'privacy' | 'terms' | 'copyright'

type Props = {
  page: WorkspacePage
  signedIn: boolean
  profile?: { id: string; display_name: string | null; imvu_username: string | null; avatar_url: string | null } | null
  moderator: boolean
  expanded: boolean
  mobileOpen: boolean
  unreadMessages: number
  unreadApplications: number
  onToggle: () => void
  onClose: () => void
  onNavigate: (page: WorkspacePage) => void
  onAction: (action: 'login' | 'signup' | 'post' | 'profile' | 'settings' | 'notifications') => void
}

export default function WorkspaceSidebar(props: Props) {
  const { page, signedIn, expanded, mobileOpen, onToggle, onClose, onNavigate, onAction } = props
  const wide = expanded || mobileOpen
  const primary = [
    { page: 'home', label: 'Home', icon: Home },
    { page: 'jobs', label: 'Find jobs', icon: BriefcaseBusiness },
    { page: 'talent', label: 'Find creators', icon: UsersRound },
    { page: 'commission-board', label: 'Commission board', icon: Compass },
  ] as const
  const personal = [
    { page: 'my-jobs', label: 'My jobs', icon: FileText },
    { page: 'applications', label: 'Applications', icon: FileText, count: props.unreadApplications },
    { page: 'messages', label: 'Messages', icon: MessageCircle, count: props.unreadMessages },
    { page: 'portfolio', label: 'My portfolio', icon: FolderOpen },
    { page: 'commissions', label: 'My commissions', icon: Wallet },
    ...(props.moderator ? [{ page: 'moderation' as const, label: 'Moderation', icon: ShieldCheck }] : []),
  ] as const
  const navItem = (item: { page: WorkspacePage; label: string; icon: typeof Home; count?: number }) => {
    const Icon = item.icon
    return <a key={item.page} href={pagePath(item.page)} className={`workspace-nav-item${page === item.page ? ' active' : ''}`}
      aria-label={item.label} aria-current={page === item.page ? 'page' : undefined} title={!wide ? item.label : undefined}
      onClick={event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        onNavigate(item.page)
      }}>
      <Icon size={20} strokeWidth={1.8}/><span className="workspace-nav-label">{item.label}</span>
      {!!item.count && <span className="workspace-count">{item.count > 99 ? '99+' : item.count}</span>}
    </a>
  }
  const action = (label: string, Icon: typeof Home, value: Parameters<Props['onAction']>[0]) =>
    <button type="button" className={`workspace-nav-item${value === 'post' ? ' workspace-post' : ''}`}
      aria-label={label} title={!wide ? label : undefined} onClick={() => onAction(value)}>
      <Icon size={20} strokeWidth={1.8}/><span className="workspace-nav-label">{label}</span>
    </button>
  return <>
    <div className={`workspace-scrim${mobileOpen ? ' is-open' : ''}`} aria-hidden="true" onClick={onClose}/>
    <aside className={`workspace-sidebar${expanded ? ' expanded' : ''}${mobileOpen ? ' mobile-open' : ''}`}
      role={mobileOpen ? 'dialog' : undefined} aria-modal={mobileOpen ? true : undefined} aria-label="Workspace navigation">
      <div className="workspace-brand">
        <button type="button" className="workspace-logo" onClick={mobileOpen ? onClose : onToggle}
          aria-label={mobileOpen ? 'Close navigation' : wide ? 'Collapse navigation' : 'Expand navigation'} title={mobileOpen ? 'Close navigation' : wide ? 'Collapse navigation' : 'Expand navigation'}>
          <VUMark/>
        </button>
        {wide && <button type="button" className="workspace-collapse" onClick={mobileOpen ? onClose : onToggle} aria-label="Close expanded navigation">{mobileOpen ? <X size={20}/> : <PanelLeftClose size={20}/>}</button>}
      </div>
      <div className="workspace-scroll">
        <nav aria-label="Explore workspace">{primary.map(navItem)}</nav>
        {signedIn && <><div className="workspace-section-label">Workspace</div><nav aria-label="Your workspace">{personal.map(navItem)}</nav></>}
        <div className="workspace-section-label">Actions</div>
        {action('Post a job', Plus, 'post')}
        {navItem({ page: 'how', label: 'Using VUDesk', icon: CircleHelp })}
      </div>
      <div className="workspace-account">
        {signedIn ? <>
          {action('Notifications', Bell, 'notifications')}
          <div className="workspace-account-profile">
            <button type="button" className="workspace-profile-link" aria-label="View your profile" title={!wide ? 'Your profile' : undefined} onClick={() => onAction('profile')}>
              <span className="workspace-profile-avatar">{props.profile?.avatar_url ? <img src={props.profile.avatar_url} alt=""/> : <DefaultAvatar seed={props.profile?.id ?? 'workspace'}/>}</span>
              {wide && <span className="workspace-profile-copy"><strong>{props.profile?.display_name || 'Your profile'}</strong>{props.profile?.imvu_username && <small>@{props.profile.imvu_username}</small>}</span>}
            </button>
            <button type="button" className="workspace-profile-settings" aria-label="Settings" title="Settings" onClick={() => onAction('settings')}><Settings size={20} strokeWidth={1.8}/></button>
          </div>
        </> : <>{action('Sign in', LogIn, 'login')}{action('Create account', UserRound, 'signup')}</>}
      </div>
    </aside>
    <header className="workspace-mobile-header">
      <a className="mobile-brand" href="/" aria-label="VUDesk home" onClick={event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        onNavigate('home')
      }}><VUMark/></a>
      <div className="mobile-header-actions">
        <button type="button" className="mobile-account-action" onClick={() => onAction(signedIn ? 'post' : 'login')}>{signedIn ? 'Post a job' : 'Sign in'}</button>
        <button type="button" className="mobile-navigation-toggle" onClick={onToggle} aria-label="Open navigation" aria-expanded={mobileOpen}><Menu size={22}/></button>
      </div>
    </header>
  </>
}
