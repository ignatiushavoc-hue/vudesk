import AccountDrawerPresence from './AccountDrawerPresence'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import WorkspaceSidebar from './WorkspaceSidebar'
import SiteFooter from './SiteFooter'
import LegalPageView from './LegalPages'
import { legacyPage, pageFromPath, pagePath } from './routes'
import ThemedSelect from './ThemedSelect'
import DefaultAvatar from './DefaultAvatar'
import DiscoveryGuide from './DiscoveryGuide'
import LandingPage, { VUMark } from './LandingPage'
import { CreatorCardGrid } from './CreatorCard'
import { CreatorRatingControl, CreatorRatingDisplay } from './CreatorRatings'
import type { CreatorRatingMap } from './CreatorRatings'
import CreatorWelcome from './CreatorWelcome'
import { supabase } from './lib/supabase'
import { profileMediaPath, signProfileAvatar, signProfileAvatars } from './lib/profileMedia'
import { ArrowUpRight, Search, SlidersHorizontal, BriefcaseBusiness, Plus, X, ChevronLeft, ChevronRight, Clock3, MessageCircle, RefreshCw, Monitor, Moon, Sun, LogOut } from 'lucide-react'

// Load workspace screens only when they are opened.
const AuthScreen = lazy(() => import('./AuthScreen'))
const ApplicationsDashboard = lazy(() => import('./ApplicationsDashboard'))
const MessagingInbox = lazy(() => import('./MessagingInbox'))
const CommissionWorkspace = lazy(() => import('./CommissionWorkspace'))
const CommissionMarketplace = lazy(() => import('./CommissionMarketplace'))
const ModerationDashboard = lazy(() => import('./ModerationDashboard'))
const PortfolioManager = lazy(() => import('./PortfolioManager'))
const CreatorPortfolio = lazy(() => import('./PortfolioManager').then(module => ({ default: module.CreatorPortfolio })))
const CreatorServices = lazy(() => import('./CreatorServices'))
const ReportDialog = lazy(() => import('./ReportDialog'))

function ScreenLoading() {
  return <div className="screen-loading" role="status"><span className="button-spinner" aria-hidden="true"/> Loading…</div>
}

type Job = {
  id: string; poster_id: string; title: string; category: string
  description: string; requirements: string | null; skills: string[]; budget_type: string
  budget_min: number | null; budget_max: number | null; budget_currency: string | null
  positions_count: number; status: string; published_at: string | null; created_at: string
}
type Profile = {
  id: string; display_name: string | null; imvu_username: string | null
  avatar_url: string | null; bio: string | null; specialties: string[] | null
  services: string[] | null; profile_visibility: string; availability: 'available' | 'limited' | 'unavailable'
}
async function loadSidebarProfile(userId: string): Promise<Profile | null> {
  if (!supabase) return null
  const { data } = await supabase.from('profiles')
    .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, profile_visibility, availability')
    .eq('id', userId).maybeSingle()
  return data ? signProfileAvatar(data as Profile) : null
}
const categories = [
  ['all', 'All categories'], ['clothing_fashion', 'Clothing & fashion'], ['accessories', 'Accessories'],
  ['rooms_furniture', 'Rooms & furniture'], ['textures_materials', 'Textures & materials'],
  ['avatars_appearance', 'Avatars & appearance'], ['graphics_branding', 'Graphics & branding'],
  ['animation_poses', 'Animation & poses'], ['technical_other', 'Technical & other'],
]
const categoryName = (key: string) => categories.find(([value]) => value === key)?.[1] ?? 'Other'
async function fetchCreatorRatingSummaries(): Promise<CreatorRatingMap> {
  if (!supabase) return {}
  const { data, error: ratingError } = await supabase.rpc('get_creator_rating_summaries')
  if (ratingError || !data) return {}
  return Object.fromEntries(data.map((row: { creator_id: string; rating_count: number | string; average_rating: number | string }) => [row.creator_id, {
    count: Number(row.rating_count),
    average: Number(row.average_rating),
  }]))
}
async function fetchTopCreators(summaries: CreatorRatingMap, directoryProfiles: Profile[]): Promise<Profile[]> {
  const ratedIds = Object.entries(summaries)
    .filter(([, summary]) => summary.count > 0)
    .sort((a, b) => b[1].count - a[1].count || b[1].average - a[1].average)
    .map(([id]) => id)
  const ids = [...new Set([...ratedIds, ...directoryProfiles.map(profile => profile.id)])].slice(0, 3)
  const known = new Map(directoryProfiles.map(profile => [profile.id, profile]))
  const missingIds = ids.filter(id => !known.has(id))
  if (missingIds.length && supabase) {
    const { data, error: profileError } = await supabase.from('profiles')
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, profile_visibility, availability')
      .eq('profile_visibility', 'public').in('id', missingIds)
    if (!profileError && data) for (const profile of await signProfileAvatars(data as Profile[])) known.set(profile.id, profile)
  }
  return ids.map(id => known.get(id)).filter((profile): profile is Profile => Boolean(profile))
}
const shortDate = (value: string | null) => value ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Recently'
const notificationTimestamp = (value: string) => {
  const timestamp = new Date(value).getTime()
  if (!Number.isFinite(timestamp)) return 'Recently'
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (seconds < 45) return 'Just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`
  if (seconds < 2592000) return `${Math.floor(seconds / 604800)}w ago`
  if (seconds < 31536000) return `${Math.floor(seconds / 2592000)}mo ago`
  return `${Math.floor(seconds / 31536000)}y ago`
}
const currencySymbol = (value: string | null) => {
  const raw = (value ?? '').trim()
  const key = raw.toLowerCase().replace(/[^a-z0-9]/g, '')
  const symbols: Record<string, string> = {
    usd: '$', us: '$', dollar: '$', dollars: '$', usdollar: '$', usdollars: '$',
    ngn: '₦', naira: '₦', nairas: '₦', nigeriannaira: '₦',
    eur: '€', euro: '€', euros: '€',
    gbp: '£', pound: '£', pounds: '£', britishpound: '£', poundsterling: '£',
    cad: 'C$', canadadollar: 'C$', canadiandollar: 'C$', canadiandollars: 'C$',
    aud: 'A$', australiandollar: 'A$', australiandollars: 'A$',
    zar: 'R', rand: 'R', southafricanrand: 'R',
    inr: '₹', rupee: '₹', rupees: '₹', indianrupee: '₹',
    jpy: '¥', yen: '¥', japaneseyen: '¥',
    cny: '¥', yuan: '¥', chineseyuan: '¥',
    kes: 'KSh', kenyanshilling: 'KSh',
    ghs: '₵', cedi: '₵', ghanaiancedi: '₵',
    brl: 'R$', real: 'R$', brazilianreal: 'R$',
    chf: 'CHF', swissfranc: 'CHF',
    mxn: 'MX$', mexicanpeso: 'MX$',
    imvucredits: 'IMVU Credits', imvucredit: 'IMVU Credits',
  }
  if (symbols[key]) return symbols[key]
  if (raw === '$' || raw === '₦' || raw === '€' || raw === '£' || raw === '₹' || raw === '¥' || raw === '₵') return raw
  return raw || ''
}
const formatAmount = (value: number | null) => {
  if (value == null) return null
  const amount = Number(value)
  if (!Number.isFinite(amount)) return null
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(amount)
}
const money = (job: Job) => {
  if (job.budget_type === 'negotiable') return 'Negotiable'
  if (job.budget_type === 'not_specified') return 'Budget not specified'
  const symbol = currencySymbol(job.budget_currency)
  const minimum = formatAmount(job.budget_min)
  const maximum = formatAmount(job.budget_max)
  if (job.budget_type === 'range') {
    if (!minimum && !maximum) return 'Budget not specified'
    const suffix = symbol === 'IMVU Credits' ? ' Credits' : ''
    const prefix = symbol && symbol !== 'IMVU Credits' ? symbol : ''
    return minimum && maximum
      ? `${prefix}${minimum} – ${prefix}${maximum}${suffix}`
      : `${prefix}${minimum || maximum}${suffix}`
  }
  if (!minimum) return 'Budget not specified'
  return symbol === 'IMVU Credits' ? `${minimum} IMVU Credits` : `${symbol}${minimum}`
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [isModerator, setIsModerator] = useState(false)
  const isPasswordRecovery = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('type') === 'recovery'
  const [authOpen, setAuthOpen] = useState(isPasswordRecovery)
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'recovery'>(isPasswordRecovery ? 'recovery' : 'signup')
  const [page, setPage] = useState<'home' | 'jobs' | 'talent' | 'how' | 'applications' | 'messages' | 'commissions' | 'commission-board' | 'moderation' | 'portfolio' | 'my-jobs' | 'privacy' | 'terms' | 'copyright'>(() => {
    if (new URLSearchParams(window.location.search).has('commission_invite')) return 'commissions'
    return legacyPage(window.location.hash) ?? pageFromPath(window.location.pathname) ?? 'home'
  })
  const [jobs, setJobs] = useState<Job[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [ownProfile, setOwnProfile] = useState<Profile | null>(null)
  const [featuredCreators, setFeaturedCreators] = useState<Profile[]>([])
  const [ratingSummaries, setRatingSummaries] = useState<CreatorRatingMap>({})
  const [jobsTotal, setJobsTotal] = useState(0)
  const [profilesTotal, setProfilesTotal] = useState(0)
  const [jobsLoadingMore, setJobsLoadingMore] = useState(false)
  const [profilesLoadingMore, setProfilesLoadingMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [profilesError, setProfilesError] = useState(false)
  const [directoryAttempt, setDirectoryAttempt] = useState(0)
  const [actionError, setActionError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [selectedCreator, setSelectedCreator] = useState<Profile | null>(null)
  const [reportTarget, setReportTarget] = useState<{ type: 'job' | 'profile' | 'application'; id: string } | null>(null)
  const [applicationCheck, setApplicationCheck] = useState<'idle' | 'checking' | 'eligible' | 'applied' | 'error'>('idle')
  const [existingApplicationId, setExistingApplicationId] = useState<string | null>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [sidebarExpanded, setSidebarExpanded] = useState(false)
  const [profileEditOpen, setProfileEditOpen] = useState(false)
  const [creatorWelcomeOpen, setCreatorWelcomeOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [showUnreadBadges, setShowUnreadBadges] = useState(() => {
    try { return window.localStorage.getItem('vudesk-unread-badges') !== 'off' } catch { return true }
  })
  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('vudesk-theme')
      return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'dark'
    } catch { return 'dark' }
  })
  const [postOpen, setPostOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [notifications, setNotifications] = useState<Array<{id:string; title:string; body:string; notification_type:string; data:Record<string, unknown>; read_at:string|null; created_at:string}>>([])
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [unreadMessageCount, setUnreadMessageCount] = useState(0)
  const [unreadApplicationCount, setUnreadApplicationCount] = useState(0)
  const [activeApplicationId, setActiveApplicationId] = useState<string | null>(null)
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const routeInitialized = useRef(false)
  const pageSize = 10

  useEffect(() => { window.scrollTo(0, 0) }, [page])

  useEffect(() => {
    const closeDrawerOnResize = () => {
      if (window.innerWidth >= 768) setMobileMenuOpen(false)
    }
    window.addEventListener('resize', closeDrawerOnResize)
    return () => window.removeEventListener('resize', closeDrawerOnResize)
  }, [session])

  // Dismiss notifications on outside interaction, but keep them open while their own list scrolls.
  useEffect(() => {
    if (!notificationsOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Element && !target.closest('.notification-wrap')) {
        setNotificationsOpen(false)
      }
    }
    const handleScroll = (event: Event) => {
      const target = event.target
      const menu = document.querySelector('.notification-menu')
      if (menu && target instanceof Node && menu.contains(target)) return
      setNotificationsOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotificationsOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('scroll', handleScroll, true)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('scroll', handleScroll, true)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [notificationsOpen])

  // Keep the selected public section in the URL so reloads and browser history restore it.
  useEffect(() => {
    const route = page
    if (new URLSearchParams(window.location.hash.replace(/^#/, '')).get('type') === 'recovery') return
    const path = pagePath(route)
    if (window.location.pathname !== path || legacyPage(window.location.hash)) {
      if (routeInitialized.current) window.history.pushState(null, '', path)
      else window.history.replaceState(null, '', path + window.location.search)
    }
    if (!checking && window.location.hash) window.history.replaceState(null, '', path + window.location.search)
    routeInitialized.current = true
    const syncPageFromUrl = () => {
      const nextRoute = legacyPage(window.location.hash) ?? pageFromPath(window.location.pathname) ?? 'home'
      setPage(current => current === nextRoute ? current : nextRoute)
    }
    window.addEventListener('popstate', syncPageFromUrl)
    window.addEventListener('hashchange', syncPageFromUrl)
    return () => {
      window.removeEventListener('popstate', syncPageFromUrl)
      window.removeEventListener('hashchange', syncPageFromUrl)
    }
  }, [page, checking])

  // Apply the saved appearance preference; System follows the device setting.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const applyTheme = () => {
      const resolved = theme === 'system' ? (media.matches ? 'light' : 'dark') : theme
      document.documentElement.dataset.theme = resolved
      document.documentElement.style.colorScheme = resolved
      try { window.localStorage.setItem('vudesk-theme', theme) } catch { /* Storage may be unavailable. */ }
    }
    applyTheme()
    if (theme !== 'system') return
    media.addEventListener('change', applyTheme)
    return () => media.removeEventListener('change', applyTheme)
  }, [theme])

  // Lock the document behind every modal and aggressively clear stale locks
  // when the final modal closes (including when account deletion signs out).
  useEffect(() => {
    const body = document.body
    const html = document.documentElement
    const modalOpen = Boolean(selectedJob || selectedCreator || reportTarget || profileEditOpen || creatorWelcomeOpen || (settingsOpen && session) || postOpen || applyOpen || mobileMenuOpen || authOpen)

    if (!modalOpen) {
      const lockedTop = body.style.position === 'fixed' ? Math.abs(Number.parseInt(body.style.top || '0', 10)) : window.scrollY
      html.style.overflow = ''
      body.style.position = ''
      body.style.top = ''
      body.style.left = ''
      body.style.right = ''
      body.style.width = ''
      window.scrollTo(0, Number.isFinite(lockedTop) ? lockedTop : 0)
      return
    }

    const scrollY = window.scrollY
    const previous = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
    }

    html.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'

    return () => {
      html.style.overflow = previous.htmlOverflow
      body.style.position = previous.bodyPosition
      body.style.top = previous.bodyTop
      body.style.left = previous.bodyLeft
      body.style.right = previous.bodyRight
      body.style.width = previous.bodyWidth
      window.scrollTo(0, scrollY)
    }
  }, [selectedJob, selectedCreator, reportTarget, profileEditOpen, creatorWelcomeOpen, settingsOpen, postOpen, applyOpen, mobileMenuOpen, authOpen, session?.user.id])

  useEffect(() => {
    let active = true
    setOwnProfile(null)
    if (!session?.user.id || !supabase) return
    const userId = session.user.id
    void loadSidebarProfile(userId).then(profile => { if (active) setOwnProfile(profile) })
    return () => { active = false }
  }, [session?.user.id])

  useEffect(() => {
    if (!session || !supabase) { setIsModerator(false); return }
    let alive = true
    supabase.rpc('is_vudesk_moderator').then(({ data, error: permissionError }) => {
      if (alive) setIsModerator(!permissionError && Boolean(data))
    })
    return () => { alive = false }
  }, [session?.user.id])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    // INITIAL_SESSION is the single source of truth. A separate getSession()
    // request can resolve late and overwrite a newer auth-state event.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setChecking(false)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('VUDesk is not connected to its database yet.'); setProfilesError(true); setLoading(false); return }
      // Jobs and creator profiles are independent; fetch them together so
      // neither request adds its latency to the other.
      setError('')
      setProfilesError(false)
      setLoading(true)
      const [jobsResult, profilesResult, ratingsResult] = await Promise.all([
        supabase.from('jobs')
          .select('id, poster_id, title, category, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at', { count: 'exact' })
          .eq('status', 'open').order('created_at', { ascending: false }).order('id', { ascending: true }).range(0, 99),
        supabase.from('profiles')
          .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, profile_visibility, availability', { count: 'exact' })
          .eq('profile_visibility', 'public').order('created_at', { ascending: false }).order('id', { ascending: true }).range(0, 99),
        fetchCreatorRatingSummaries(),
      ])
      if (!alive) return
      setRatingSummaries(ratingsResult)
      if (jobsResult.error) {
        setError(jobsResult.error.message)
        setJobs([])
      } else {
        setJobs((jobsResult.data ?? []) as Job[])
        setJobsTotal(jobsResult.count ?? 0)
      }
      if (!profilesResult.error) {
        const profileRows = (profilesResult.data ?? []) as Profile[]
        const initialProfiles = await signProfileAvatars(profileRows)
        setProfiles(initialProfiles)
        setProfilesTotal(profilesResult.count ?? 0)
        const rankedProfiles = await fetchTopCreators(ratingsResult, initialProfiles)
        if (!alive) return
        setFeaturedCreators(rankedProfiles)
      } else {
        setProfiles([])
        setFeaturedCreators([])
        setProfilesError(true)
      }
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [directoryAttempt])

  useEffect(() => {
    if (!supabase || !profiles.length) return
    const client = supabase
    const refreshProfileAvatars = async () => {
      if (document.visibilityState !== 'visible') return
      const profileIds = profiles.map(profile => profile.id)
      const { data, error: refreshError } = await client.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, profile_visibility, availability')
        .in('id', profileIds)
      if (refreshError || !data) return
      const refreshed = await signProfileAvatars(data as Profile[])
      const byId = new Map(refreshed.map(profile => [profile.id, profile]))
      setProfiles(current => current.map(profile => byId.get(profile.id) ?? profile))
    }
    document.addEventListener('visibilitychange', refreshProfileAvatars)
    return () => document.removeEventListener('visibilitychange', refreshProfileAvatars)
  }, [profiles])

  useEffect(() => {
    if (!selectedJob || !session || !supabase || selectedJob.poster_id === session.user.id) {
      setApplicationCheck('idle')
      setExistingApplicationId(null)
      return
    }
    let alive = true
    setApplicationCheck('checking')
    async function checkApplication() {
      const { data, error: lookupError } = await supabase!
        .from('job_applications')
        .select('id')
        .eq('job_id', selectedJob!.id)
        .eq('applicant_id', session!.user.id)
        .neq('status', 'withdrawn')
        .limit(1)
        .maybeSingle()
      if (!alive) return
      setApplicationCheck(lookupError ? 'error' : data ? 'applied' : 'eligible')
      setExistingApplicationId(data?.id ?? null)
    }
    void checkApplication()
    return () => { alive = false }
  }, [selectedJob?.id, selectedJob?.poster_id, session?.user.id])

  useEffect(() => {
    if (!actionError) return
    const timeout = window.setTimeout(() => setActionError(''), 5000)
    return () => window.clearTimeout(timeout)
  }, [actionError])

  useEffect(() => {
    if (!session || !supabase) { setUnreadApplicationCount(0); return }
    let alive = true
    const loadUnreadApplications = async () => {
      const { count, error: countError } = await supabase!
        .from('job_applications')
        .select('id, jobs!inner(poster_id)', { count: 'exact', head: true })
        .eq('jobs.poster_id', session.user.id)
        .eq('status', 'submitted')
      if (alive && !countError) setUnreadApplicationCount(count ?? 0)
    }
    void loadUnreadApplications()
    const channel = supabase!
      .channel(`unread-applications-${session.user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'job_applications' }, () => { void loadUnreadApplications() })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'job_applications' }, () => { void loadUnreadApplications() })
      .subscribe()
    const refreshWhenVisible = () => { if (document.visibilityState === 'visible') void loadUnreadApplications() }
    const interval = window.setInterval(refreshWhenVisible, 30000)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      alive = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      void supabase!.removeChannel(channel)
    }
  }, [session])

  useEffect(() => {
    if (!session || !supabase) { setUnreadMessageCount(0); return }
    let alive = true
    const loadUnreadMessages = async () => {
      // Count unread messages only through conversations visible to this participant.
      // The inner relationship avoids fetching every conversation ID into the browser.
      const { count, error: unreadError } = await supabase!
        .from('conversation_messages')
        .select('id, conversations!inner(participant_one,participant_two)', { count: 'exact', head: true })
        .neq('sender_id', session.user.id)
        .is('read_at', null)
        .or(`participant_one.eq.${session.user.id},participant_two.eq.${session.user.id}`, { referencedTable: 'conversations' })
      if (alive && !unreadError) setUnreadMessageCount(count ?? 0)
    }
    void loadUnreadMessages()
    const channel = supabase!
      .channel(`unread-messages-${session.user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_messages' }, () => { void loadUnreadMessages() })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversation_messages' }, () => { void loadUnreadMessages() })
      .subscribe()
    const refreshWhenVisible = () => { if (document.visibilityState === 'visible') void loadUnreadMessages() }
    const interval = window.setInterval(refreshWhenVisible, 30000)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      alive = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      void supabase!.removeChannel(channel)
    }
  }, [session])

  useEffect(() => {
    if (!session || !supabase) { setNotifications([]); return }
    let alive = true
    const loadNotifications = async () => {
      const { data, error: notificationError } = await supabase!.from('notifications')
        .select('id,title,body,notification_type,data,read_at,created_at')
        .eq('recipient_id', session.user.id).order('created_at', { ascending: false }).limit(30)
      if (alive && !notificationError) {
        const fetched = (data ?? []) as typeof notifications
        // Read state only moves forward. Preserve an optimistic read if an older
        // polling request finishes after the mark-as-read update.
        setNotifications(current => {
          const alreadyRead = new Map(current.filter(item => item.read_at).map(item => [item.id, item.read_at]))
          return fetched.map(item => alreadyRead.has(item.id) ? { ...item, read_at: alreadyRead.get(item.id)! } : item)
        })
      }
    }
    void loadNotifications()
    // Realtime keeps the notification list current; polling remains a fallback
    // in case the subscription is unavailable or temporarily disconnected.
    const channel = supabase!
      .channel(`notifications-${session.user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${session.user.id}` }, () => { void loadNotifications() })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${session.user.id}` }, () => { void loadNotifications() })
      .subscribe()
    const refreshWhenVisible = () => { if (document.visibilityState === 'visible') void loadNotifications() }
    const interval = window.setInterval(refreshWhenVisible, 60000)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      alive = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      void supabase!.removeChannel(channel)
    }
  }, [session])

  async function openNotification(notification: typeof notifications[number]) {
    if (!supabase || !session) return
    if (!notification.read_at) {
      const readAt = new Date().toISOString()
      const { error: readError } = await supabase.from('notifications').update({ read_at: readAt }).eq('id', notification.id)
      if (!readError) setNotifications(current => current.map(item => item.id === notification.id ? { ...item, read_at: readAt } : item))
    }
    setNotificationsOpen(false)
    if (notification.data?.conversation_id) { setActiveConversationId(String(notification.data.conversation_id)); setPage('messages') }
    else if (notification.data?.application_id) { setActiveApplicationId(String(notification.data.application_id)); setPage('applications') }
    else if (notification.data?.job_id) setPage('my-jobs')
  }
  const profileMap = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles])
  const filteredJobs = useMemo(() => {
    const term = search.trim().toLowerCase()
    return jobs.filter(job => {
      const profile = profileMap.get(job.poster_id)
      const matchesTerm = !term || [job.title, job.description, categoryName(job.category), profile?.display_name, profile?.imvu_username].some(v => (v ?? '').toLowerCase().includes(term))
      return matchesTerm && (category === 'all' || job.category === category)
    }).sort((a, b) => sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at))
  }, [jobs, profileMap, search, category, sort])

  useEffect(() => { setPageNumber(1) }, [search, category, sort])
  const talent = useMemo(() => {
    const term = search.trim().toLowerCase()
    return profiles.filter(profile => profile.profile_visibility === 'public' &&
      (!term || [profile.display_name, profile.imvu_username, profile.bio, ...(profile.specialties ?? []), ...(profile.services ?? [])].some(v => (v ?? '').toLowerCase().includes(term))))
  }, [profiles, search])
  const visibleJobs = filteredJobs.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize))

  async function loadMoreJobs() {
    if (!supabase || jobsLoadingMore || jobs.length >= jobsTotal) return
    setJobsLoadingMore(true)
    const { data, error: loadError } = await supabase.from('jobs')
      .select('id, poster_id, title, category, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at')
      .eq('status', 'open').order('created_at', { ascending: false }).order('id', { ascending: true }).range(jobs.length, jobs.length + 99)
    if (loadError) setError(loadError.message)
    else setJobs(current => [...current, ...((data ?? []) as Job[]).filter(job => !current.some(existing => existing.id === job.id))])
    setJobsLoadingMore(false)
  }

  async function loadMoreProfiles() {
    if (!supabase || profilesLoadingMore || profiles.length >= profilesTotal) return
    setProfilesLoadingMore(true)
    const { data, error: loadError } = await supabase.from('profiles')
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, profile_visibility, availability')
      .eq('profile_visibility', 'public').order('created_at', { ascending: false }).order('id', { ascending: true }).range(profiles.length, profiles.length + 99)
    if (loadError) setError(loadError.message)
    else {
      const signed = await signProfileAvatars((data ?? []) as Profile[])
      setProfiles(current => [...current, ...signed.filter(profile => !current.some(existing => existing.id === profile.id))])
    }
    setProfilesLoadingMore(false)
  }

  function openAuth(mode: 'login' | 'signup' = 'signup') { setAuthMode(mode); setAuthOpen(true) }
  return <div className={`site-shell workspace-shell${sidebarExpanded ? ' sidebar-expanded' : ''}${page === 'home' ? ' home-shell' : ''}`}>
    {actionError && <div className="app-action-feedback" role="alert"><span>{actionError}</span><button type="button" onClick={() => setActionError('')}>Dismiss</button></div>}
    <WorkspaceSidebar page={page} signedIn={Boolean(session)} profile={ownProfile}
      moderator={isModerator} expanded={sidebarExpanded} mobileOpen={mobileMenuOpen}
      unreadMessages={showUnreadBadges ? unreadMessageCount : 0} unreadApplications={showUnreadBadges ? unreadApplicationCount : 0}
      onToggle={() => {
        if (window.innerWidth < 768) setMobileMenuOpen(true)
        else setSidebarExpanded(value => !value)
      }}
      onClose={() => setMobileMenuOpen(false)}
      onNavigate={destination => {
        setPage(destination); setPageNumber(1); setSearch(''); setMobileMenuOpen(false)
      }}
      onAction={action => {
        setMobileMenuOpen(false)
        if (action === 'login' || action === 'signup') openAuth(action)
        else if (action === 'post') { if (session) setPostOpen(true); else openAuth('login') }
        else if (action === 'profile') {
          if (ownProfile) setSelectedCreator(ownProfile)
          else if (session) void loadSidebarProfile(session.user.id).then(profile => {
            if (profile) { setOwnProfile(profile); setSelectedCreator(profile) }
            else setActionError('Your profile couldn’t be loaded. Please try again.')
          })
        }
        else if (action === 'settings') setSettingsOpen(true)
        else if (action === 'notifications') setNotificationsOpen(value => !value)
      }}/>
    {notificationsOpen && session && <div className="workspace-notifications notification-wrap">
      <div className="notification-menu">
        <div className="notification-menu-heading">Notifications</div>
        {notifications.length ? notifications.slice(0, 12).map(item =>
          <button className={item.read_at ? 'notification-item' : 'notification-item unread'} key={item.id} onClick={() => { setNotificationsOpen(false); void openNotification(item) }}>
            <strong>{item.title}</strong><span>{item.body}</span><small>{notificationTimestamp(item.created_at)}</small>
          </button>) : <p className="notification-empty">You're all caught up.</p>}
      </div>
    </div>}
    <main className={`site-main${page === 'messages' ? ' messages-main' : ''}${page === 'home' ? ' home-main' : ''}`}>
      <Suspense fallback={<ScreenLoading/>}>
      {(page === 'privacy' || page === 'terms' || page === 'copyright') && <LegalPageView page={page} onBack={() => setPage('home')}/>}
      {page === 'home' && <LandingPage creators={featuredCreators} ratingSummaries={ratingSummaries} loading={loading} creatorsError={profilesError}
        onRetry={() => setDirectoryAttempt(value => value + 1)} signedIn={Boolean(session)}
        onCreators={() => { setSearch(''); setPage('talent') }}
        onJobs={() => { setSearch(''); setCategory('all'); setPage('jobs') }}
        onCategory={value => { setSearch(''); setCategory(value); setPage('jobs') }}
        onCreator={person => setSelectedCreator(featuredCreators.find(profile => profile.id === person.id) ?? profiles.find(profile => profile.id === person.id) ?? null)}
        onJoin={() => openAuth('signup')}/>}
      {(page === 'jobs' || page === 'talent') && <section className="page-intro discovery-intro">
        <div className="discovery-copy">
          <div className="discovery-kicker"><span aria-hidden="true"/>{page === 'jobs' ? 'Creative opportunities' : 'Creator directory'}</div>
          <h1>{page === 'jobs' ? 'Find your next opportunity.' : 'Find the right creative.'}</h1>
          <p>{page === 'jobs' ? 'Discover creative opportunities from across the IMVU community.' : 'Discover IMVU creators, explore their work and find the right person for your project.'}</p>
          <div className="discovery-count"><span aria-hidden="true"/>{loading ? 'Loading directory' : `${page === 'jobs' ? filteredJobs.length : talent.length} ${page === 'jobs' ? 'matching opportunities' : 'matching profiles'}`}</div>
        </div>
        <DiscoveryGuide creators={page === 'talent'} onNavigate={() => {
          setSearch(''); setCategory('all'); setPageNumber(1)
          setPage(page === 'talent' ? 'jobs' : 'talent')
        }}/>
      </section>}

      {(page === 'jobs' || page === 'talent') && <section className="search-panel">
        <div className="search-input-wrap"><Search size={18}/><input value={search} onChange={e => { setSearch(e.target.value); setPageNumber(1) }} placeholder={page === 'jobs' ? 'Search jobs, skills or keywords' : 'Search names, usernames or skills'} /></div>
        {page === 'jobs' && <>
          <button className="mobile-filter-toggle" type="button" aria-expanded={mobileFiltersOpen} onClick={() => setMobileFiltersOpen(open => !open)}>
            <SlidersHorizontal size={16}/>{mobileFiltersOpen ? 'Hide filters' : 'Filters'}
          </button>
          <div className={`filter-row${mobileFiltersOpen ? ' mobile-filters-open' : ''}`}>
            <label><SlidersHorizontal size={15}/><ThemedSelect ariaLabel="Job category" value={category} onChange={value => { setCategory(value); setPageNumber(1) }} options={categories.map(([value, label]) => ({ value, label }))}/></label>
            <label><ThemedSelect ariaLabel="Sort jobs" value={sort} onChange={setSort} options={[{value:"newest",label:"Newest first"},{value:"oldest",label:"Oldest first"}]}/></label>
          </div>
        </>}
      </section>}

      {page === 'my-jobs' && !session ? <section className="commission-empty"><strong>Sign in to manage your jobs</strong><span>Your posted opportunities are only visible to your account.</span><button className="post-button" onClick={() => openAuth('login')}>Sign in</button></section> : page === 'my-jobs' && session ? <MyJobs userId={session.user.id} /> : page === 'applications' && !session ? <section className="commission-empty"><strong>Sign in to view your applications</strong><span>Your applications are available after you sign in.</span><button className="post-button" onClick={() => openAuth('login')}>Sign in</button></section> : page === 'messages' && !session ? <section className="commission-empty"><strong>Sign in to view your messages</strong><span>Your conversations are only available to your account.</span><button className="post-button" onClick={() => openAuth('login')}>Sign in</button></section> : page === 'portfolio' && !session ? <section className="commission-empty"><strong>Sign in to manage your portfolio</strong><span>Your creator portfolio is only visible to your account.</span><button className="post-button" onClick={() => openAuth('login')}>Sign in</button></section> : page === 'portfolio' && session ? <PortfolioManager userId={session.user.id} onClose={() => setPage('jobs')}/> : page === 'commission-board' ? <CommissionMarketplace userId={session?.user.id ?? null} onSignIn={() => openAuth('login')} onMessage={async commissionId => { if (!session || !supabase) { openAuth('login'); return; } const { data, error: startError } = await supabase.rpc('start_commission_conversation', { p_commission_id: commissionId }); if (startError || !data) { setActionError(startError?.message ?? 'Could not open this conversation. Please try again.'); return; } setActiveConversationId(String(data)); setPage('messages'); }}/> : page === 'moderation' ? <ModerationDashboard/> : page === 'commissions' && !session ? <section className="commission-empty"><strong>Sign in to view your commissions</strong><span>Sign in to manage your projects or accept a commission invitation.</span><button className="post-button" onClick={() => openAuth('login')}>Sign in</button></section> : page === 'commissions' && session ? <CommissionWorkspace userId={session.user.id} onMessage={async commissionId => { if (!supabase) return; const { data, error: startError } = await supabase.rpc('start_commission_conversation', { p_commission_id: commissionId }); if (startError || !data) { setActionError(startError?.message ?? 'Could not open this conversation. Please try again.'); return; } setActiveConversationId(String(data)); setPage('messages'); }}/> : page === 'messages' && session ? <MessagingInbox userId={session.user.id} initialConversationId={activeConversationId} onConversationOpened={() => setActiveConversationId(null)}/> : page === 'how' ? <section className="how-page">
        <div className="how-intro"><h2>From opportunity to introduction.</h2><p>VUDesk helps IMVU community members find creative work and discover people to work with. The actual project agreement stays between you and the other person.</p></div>
        <div className="how-steps">
          <article><span>01</span><h3>Discover opportunities</h3><p>Browse public job listings, search by creative category and find work that matches your skills.</p></article>
          <article><span>02</span><h3>Apply or find creators</h3><p>Apply with a short introduction, or browse public creator profiles and portfolios to find the right fit.</p></article>
          <article><span>03</span><h3>Start a conversation</h3><p>Message each other on VUDesk to discuss the project. Share external contact details only if you both choose to.</p></article>
        </div>
        <div className="how-notice"><strong>Important</strong><p>VUDesk is a discovery and introduction platform. It does not process payments, hold funds, supervise work or guarantee another member. Verify who you are dealing with before sharing money or sensitive information.</p></div>
        <div className="how-cta"><button className="post-button" onClick={() => setPage('jobs')}>Browse jobs <ArrowUpRight size={16}/></button><button className="outline-button" onClick={() => setPage('talent')}>Find creators</button></div>
      </section> : page === 'applications' && session ? <ApplicationsDashboard userId={session.user.id} selectedApplicationId={activeApplicationId} onMessageApplication={async (applicationId) => { if (!supabase) return; const { data, error: startError } = await supabase.rpc('start_application_conversation', { p_application_id: applicationId }); if (startError || !data) { console.error('start_application_conversation failed', startError); setActionError(startError?.message || 'The database did not return a conversation. Please try again.'); return; } setActiveConversationId(String(data)); setPage('messages'); }} onReportApplication={applicationId => setReportTarget({ type: 'application', id: applicationId })} /> : page === 'jobs' ? <section className="results-section jobs-results-section">
        <div className="results-heading"><div><h2>Current opportunities</h2><span>{filteredJobs.length} {filteredJobs.length === 1 ? 'listing' : 'listings'}</span></div><button className="text-link" onClick={() => { setSearch(''); setCategory('all'); setSort('newest') }}>Clear filters</button></div>
        {loading ? <div className="empty-results" role="status">Loading opportunities…</div> : error ? <div className="empty-results error-state" role="status"><strong>Jobs couldn’t load.</strong><button className="outline-button" onClick={() => setDirectoryAttempt(value => value + 1)}>Try again</button></div> : visibleJobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>No opportunities found</strong><span>Try changing your search or filters.</span></div> :
          <div className="job-list">{visibleJobs.map(job => {
            const poster = profileMap.get(job.poster_id)
            return <article className="job-row" key={job.id}>
              <button className="job-main" onClick={() => setSelectedJob(job)}>
                <div className="job-title-line"><h3>{job.title}</h3><span className="job-category">{categoryName(job.category)}</span></div>
                <div className="job-meta"><span className="job-author">{poster?.display_name || 'IMVU member'} <i>@{poster?.imvu_username || 'username'}</i></span><span className="job-date"><Clock3 size={13}/>{shortDate(job.published_at ?? job.created_at)}</span></div>
              </button>
              <div className="job-side"><strong className="job-budget">{money(job)}</strong><span className="job-secondary">{job.positions_count} {job.positions_count === 1 ? 'creator' : 'creators'} needed</span><span className="view-details job-details-link">View details <ArrowUpRight size={13}/></span></div>
            </article>
          })}</div>}
        {!loading && !error && filteredJobs.length > pageSize && <div className="pagination"><span>Page {pageNumber} of {totalPages}</span><div><button disabled={pageNumber === 1} onClick={() => setPageNumber(v => v - 1)}><ChevronLeft size={16}/></button><button disabled={pageNumber === totalPages} onClick={() => setPageNumber(v => v + 1)}><ChevronRight size={16}/></button></div></div>}
        {!loading && !error && jobs.length < jobsTotal && <div className="pagination"><span>Showing {jobs.length} of {jobsTotal} open listings</span><button type="button" disabled={jobsLoadingMore} onClick={() => void loadMoreJobs()}>{jobsLoadingMore ? 'Loading…' : 'Load more jobs'}</button></div>}
        </section> : page === 'talent' ? <section className="results-section">
        <div className="results-heading"><div><h2>Creator profiles</h2><span>{talent.length} public profiles</span></div></div>
        {loading ? <div className="empty-results" role="status">Loading profiles…</div> : profilesError ? <div className="empty-results" role="status">Creator profiles couldn’t load. <button className="outline-button" onClick={() => setDirectoryAttempt(value => value + 1)}>Try again</button></div> : !talent.length ? <div className="empty-results">No profiles match your search.</div> : <CreatorCardGrid creators={talent} ratingSummaries={ratingSummaries} onOpen={setSelectedCreator}/>}
        {!loading && profiles.length < profilesTotal && <div className="pagination"><span>Showing {profiles.length} of {profilesTotal} public profiles</span><button type="button" disabled={profilesLoadingMore} onClick={() => void loadMoreProfiles()}>{profilesLoadingMore ? 'Loading…' : 'Load more creators'}</button></div>}
      </section> : null}
      {page === 'jobs' && talent.length > 0 && <section className="results-section talent-preview-section"><div className="results-heading"><div><h2>Discover creators</h2><span>Discover creators from IMVU</span></div><button className="text-link" onClick={() => setPage('talent')}>View all creators</button></div><CreatorCardGrid creators={talent.slice(0, 3)} ratingSummaries={ratingSummaries} onOpen={setSelectedCreator}/></section>}
      </Suspense>
    </main>
    {page !== 'messages' && page !== 'commissions' && <SiteFooter onNavigate={destination => {
      setPage(destination); setPageNumber(1); setSearch('')
    }}/>}

    {selectedCreator && <CreatorProfileModal profile={selectedCreator} jobs={jobs.filter(job => job.poster_id === selectedCreator.id && job.status === 'open')}
      onEditProfile={session?.user.id === selectedCreator.id ? () => { setSelectedCreator(null); setProfileEditOpen(true) } : undefined}
      ratingSummary={ratingSummaries[selectedCreator.id]} raterId={session?.user.id ?? null}
      onRequireSignIn={() => openAuth('login')} onMessage={async creatorId => {
        if (!session) { openAuth('login'); return }
        if (!supabase) { setActionError('Messaging is unavailable right now. Please try again.'); return }
        const { data, error: startError } = await supabase.rpc('start_direct_conversation', { p_recipient_id: creatorId })
        if (startError || !data) { setActionError(startError?.message || 'Could not start this conversation. Please try again.'); return }
        setActiveConversationId(String(data))
        setSelectedCreator(null)
        setPage('messages')
      }} onRatingSaved={() => { void fetchCreatorRatingSummaries().then(async summaries => { setRatingSummaries(summaries); setFeaturedCreators(await fetchTopCreators(summaries, profiles)) }) }}
      onClose={() => setSelectedCreator(null)} onOpenJob={job => { setSelectedCreator(null); setSelectedJob(job) }}
      onReport={() => setReportTarget({ type: 'profile', id: selectedCreator.id })} canReport={Boolean(session && session.user.id !== selectedCreator.id)}/>}
    {selectedJob && <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedJob(null) }}>
      <section className="job-detail job-detail-redesign" role="dialog" aria-modal="true" aria-labelledby="job-detail-title">
        <div className="job-detail-topline">
          <span className="job-category detail-category">{categoryName(selectedJob.category)}</span>
          <div className="job-detail-top-actions">{session && session.user.id !== selectedJob.poster_id && <button type="button" className="outline-button" onClick={() => setReportTarget({ type: 'job', id: selectedJob.id })}>Report listing</button>}<button className="detail-close" onClick={() => setSelectedJob(null)} aria-label="Close job details"><X size={18}/></button></div>
        </div>
        <h2 id="job-detail-title">{selectedJob.title}</h2>
        {(() => {
          const poster = profileMap.get(selectedJob.poster_id)
          return <button className="detail-poster-card" onClick={() => { if (poster) { setSelectedJob(null); setSelectedCreator(poster) } }} disabled={!poster} aria-label={poster ? `View ${poster.display_name || poster.imvu_username || 'job poster'} profile` : undefined}>
            <span className="detail-poster-avatar">{poster?.avatar_url ? <img src={poster.avatar_url} alt=""/> : <DefaultAvatar seed={poster?.id ?? 'poster'}/>}</span>
            <span className="detail-poster-identity"><strong>{poster?.display_name || 'IMVU member'}</strong><small>@{poster?.imvu_username || 'username'}</small></span>
            <span className="detail-poster-date">Posted {shortDate(selectedJob.published_at ?? selectedJob.created_at)}</span>
            {poster && <ArrowUpRight size={15} className="detail-poster-arrow"/>}
          </button>
        })()}
        <div className="detail-summary-grid">
          <div className="detail-summary-item"><span>Budget</span><strong>{money(selectedJob)}</strong></div>
          <div className="detail-summary-item"><span>Creators needed</span><strong>{selectedJob.positions_count} {selectedJob.positions_count === 1 ? 'position' : 'positions'}</strong></div>
        </div>
        <div className="detail-section">
          <h3>About this project</h3>
          <p className="detail-copy">{selectedJob.description}</p>
        </div>
        {selectedJob.skills?.length > 0 && <div className="detail-section"><h3>Skills needed</h3><div className="skill-tags detail-skill-tags">{selectedJob.skills.map(skill => <span key={skill}>{skill}</span>)}</div></div>}
        {selectedJob.requirements && <div className="detail-section"><h3>Additional requirements</h3><p className="detail-copy">{selectedJob.requirements}</p></div>}
        <div className="detail-apply-area">
          <div className="detail-actions">{session?.user.id === selectedJob.poster_id ? <button className="post-button" disabled>You posted this job</button> : <>{applicationCheck === 'applied' && existingApplicationId && <button className="outline-button" onClick={async () => { if (!supabase) return; const { data, error: startError } = await supabase.rpc('start_application_conversation', { p_application_id: existingApplicationId }); if (startError || !data) { setActionError('Could not open this conversation. Please try again.'); return; } setActiveConversationId(String(data)); setSelectedJob(null); setPage('messages'); }}><MessageCircle size={15}/> Message poster</button>}<button className="post-button" disabled={Boolean(session && applicationCheck !== 'eligible')} onClick={() => { if (!session) openAuth(); else if (applicationCheck === 'eligible') setApplyOpen(true) }}>{!session ? 'Apply for this job' : applicationCheck === 'checking' ? 'Checking application…' : applicationCheck === 'applied' ? 'Already applied' : applicationCheck === 'error' ? 'Unable to check application' : 'Apply for this job'}{applicationCheck === 'eligible' || !session ? <ArrowUpRight size={16}/> : null}</button></>}</div>
          <p className="detail-disclaimer">VUDesk connects people. Discuss scope, payment and work independently, and verify who you are dealing with before sending money.</p>
        </div>
      </section>
    </div>}
    {settingsOpen && session && <SettingsModal showUnreadBadges={showUnreadBadges} onBadgesChange={value => { setShowUnreadBadges(value); try { window.localStorage.setItem('vudesk-unread-badges', value ? 'on' : 'off') } catch { /* Storage may be unavailable. */ } }} userId={session.user.id} onSignOut={() => { setSettingsOpen(false); void supabase?.auth.signOut({ scope: 'local' }) }} theme={theme} onThemeChange={setTheme} onVisibilityChanged={visibility => { setOwnProfile(current => current ? { ...current, profile_visibility: visibility } : current); setProfiles(current => current.map(profile => profile.id === session.user.id ? { ...profile, profile_visibility: visibility } : profile).filter(profile => profile.profile_visibility !== 'hidden')); setFeaturedCreators(current => current.map(profile => profile.id === session.user.id ? { ...profile, profile_visibility: visibility } : profile).filter(profile => profile.profile_visibility !== 'hidden')) }} onDeleted={() => { setProfiles(current => current.filter(profile => profile.id !== session.user.id)); setFeaturedCreators(current => current.filter(profile => profile.id !== session.user.id)); setSettingsOpen(false); setMobileMenuOpen(false); setSelectedCreator(null); setSelectedJob(null); }} onClose={() => setSettingsOpen(false)} />}
    {creatorWelcomeOpen && session && <CreatorWelcome onClose={() => setCreatorWelcomeOpen(false)}
      onEditProfile={() => { setCreatorWelcomeOpen(false); setProfileEditOpen(true) }}
      onAddWork={() => { setCreatorWelcomeOpen(false); setPage('portfolio') }}
      onListService={() => { setCreatorWelcomeOpen(false); setPage('commission-board') }}
      onFindCreators={() => { setCreatorWelcomeOpen(false); setSearch(''); setPage('talent') }}
      onPostJob={() => { setCreatorWelcomeOpen(false); setPage('jobs'); setPostOpen(true) }} />}
    {profileEditOpen && session && <ProfileEditorModal userId={session.user.id} onClose={() => { setProfileEditOpen(false) }} onSaved={profile => { setOwnProfile(profile); setProfiles(current => [...current.filter(item => item.id !== profile.id), profile]); setFeaturedCreators(current => current.map(item => item.id === profile.id ? profile : item)); setProfileEditOpen(false) }} />}
    {postOpen && <PostJobModal onClose={() => setPostOpen(false)} onCreated={job => { setJobs(current => [job, ...current]); setPostOpen(false); setSelectedJob(job) }} userId={session!.user.id} />}
    {applyOpen && selectedJob && session && <ApplyModal job={selectedJob} userId={session.user.id} onClose={() => setApplyOpen(false)} onSubmitted={() => { setApplyOpen(false); setSelectedJob(null) }}/>}
    {reportTarget && session && <ReportDialog reporterId={session.user.id} targetType={reportTarget.type} targetId={reportTarget.id} onClose={() => setReportTarget(null)}/>}
    <AccountDrawerPresence open={authOpen} onClose={() => setAuthOpen(false)}>
      <aside className="auth-drawer" role="dialog" aria-modal="true" aria-label="Account access" onClick={event => event.stopPropagation()}>
        <div className="auth-drawer-top"><VUMark/>
          <button type="button" className="auth-drawer-close" aria-label="Close account drawer" onClick={() => setAuthOpen(false)}><X size={20}/></button>
        </div>
        <AuthScreen key={authMode} onAuthenticated={authenticatedMode => {
          if (authenticatedMode === 'recovery') window.history.replaceState(null, '', pagePath(page))
          setAuthOpen(false)
          let firstSignIn = false
          try {
            firstSignIn = authenticatedMode === 'signup' || window.sessionStorage.getItem('vudesk-pending-first-signin') === '1'
            if (firstSignIn) window.sessionStorage.removeItem('vudesk-pending-first-signin')
          } catch { firstSignIn = authenticatedMode === 'signup' }
          if (firstSignIn) setCreatorWelcomeOpen(true)
        }} initialMode={authMode} onBack={() => setAuthOpen(false)} drawer/>
      </aside>
    </AccountDrawerPresence>
  </div>
}



function MyJobs({ userId }: { userId: string }) {
  const [jobs, setJobs] = useState<Job[]>([])
  const [jobsTotal, setJobsTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Job | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const loadRequestRef = useRef(0)
  const loadingMoreRef = useRef(false)

  const load = async () => {
    const requestId = ++loadRequestRef.current
    loadingMoreRef.current = false
    setLoadingMore(false)
    if (!supabase) { setError('Database connection is unavailable.'); setLoading(false); return }
    setLoading(true); setError('')
    const { data, error: queryError, count } = await supabase.from('jobs')
      .select('id, poster_id, title, category, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at', { count: 'exact' })
      .eq('poster_id', userId).order('created_at', { ascending: false }).order('id', { ascending: true }).range(0, 49)
    if (requestId !== loadRequestRef.current) return
    if (queryError) setError(queryError.message)
    else { setJobs((data ?? []) as Job[]); setJobsTotal(count ?? 0) }
    setLoading(false)
  }

  const loadMore = async () => {
    if (!supabase || loadingMoreRef.current || loadingMore || jobs.length >= jobsTotal) return
    const requestId = loadRequestRef.current
    const offset = jobs.length
    loadingMoreRef.current = true
    setLoadingMore(true)
    const { data, error: queryError } = await supabase.from('jobs')
      .select('id, poster_id, title, category, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at')
      .eq('poster_id', userId).order('created_at', { ascending: false }).order('id', { ascending: true }).range(offset, offset + 49)
    if (requestId !== loadRequestRef.current) return
    if (queryError) setError(queryError.message)
    else setJobs(current => {
      const existing = new Set(current.map(job => job.id))
      return [...current, ...((data ?? []) as Job[]).filter(job => !existing.has(job.id))]
    })
    loadingMoreRef.current = false
    setLoadingMore(false)
  }

  useEffect(() => { void load() }, [userId])

  async function changeStatus(job: Job, nextStatus: 'open' | 'paused' | 'closed') {
    if (!supabase || busyId) return
    setBusyId(job.id); setError('')
    const { data, error: updateError } = await supabase.from('jobs').update({ status: nextStatus })
      .eq('id', job.id).eq('poster_id', userId)
      .select('id, poster_id, title, category, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at').maybeSingle()
    if (updateError || !data) setError(updateError?.message ?? 'This listing could not be updated. Refresh and try again.')
    else setJobs(current => current.map(item => item.id === job.id ? data as Job : item))
    setBusyId(null)
  }

  return <section className="my-jobs-page">
    <div className="my-jobs-heading"><div><h1>My Jobs</h1><p>Manage the opportunities you have posted.</p></div><button className="commission-secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    {error && <p className="my-jobs-error">{error}</p>}
    {loading ? <div className="empty-results">Loading your job listings…</div> : jobs.length === 0 ? <div className="empty-results"><BriefcaseBusiness size={24}/><strong>You haven't posted any jobs yet</strong><span>Your job listings will appear here after you publish one.</span></div> :
      <><div className="my-jobs-list">{jobs.map(job => <article className="my-job-row" key={job.id}>
        <div className="my-job-copy"><div className="my-job-title"><h2>{job.title}</h2><span className={job.status === 'open' ? 'my-job-status is-open' : 'my-job-status'}>{job.status === 'open' ? 'Published' : job.status === 'paused' ? 'Paused' : job.status === 'expired' ? 'Expired' : job.status === 'draft' ? 'Draft' : job.status === 'filled' ? 'Filled' : 'Closed'}</span></div><p>{categoryName(job.category)} · {money(job)} · Posted {shortDate(job.published_at ?? job.created_at)}</p></div>
        <div className="my-job-actions"><button className="outline-button" onClick={() => setEditing(job)}>Edit</button>{busyId === job.id ? <button className="outline-button" disabled>Saving…</button> : job.status === 'open' ? <><button className="outline-button" onClick={() => void changeStatus(job, 'paused')}>Pause listing</button><button className="outline-button" onClick={() => void changeStatus(job, 'closed')}>Close listing</button></> : job.status === 'paused' ? <button className="outline-button" onClick={() => void changeStatus(job, 'open')}>Resume listing</button> : job.status === 'expired' ? <button className="outline-button" onClick={() => void changeStatus(job, 'open')}>Reopen listing</button> : null}</div>
      </article>)}</div>{jobs.length < jobsTotal && <button className="outline-button" onClick={() => void loadMore()} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more jobs'}</button>}</>}
    {editing && <PostJobModal key={editing.id} userId={userId} initialJob={editing} onClose={() => setEditing(null)} onUpdated={updated => { setJobs(current => current.map(job => job.id === updated.id ? updated : job)); setEditing(null) }}/>}
  </section>
}



function CreatorProfileModal({ profile, jobs, ratingSummary, raterId, onRequireSignIn, onMessage, onRatingSaved, onClose, onOpenJob, onReport, canReport, onEditProfile }: {
  profile: Profile; jobs: Job[]; ratingSummary?: CreatorRatingMap[string]; raterId: string | null
  onRequireSignIn: () => void; onMessage: (creatorId: string) => void; onRatingSaved: () => void; onClose: () => void
  onOpenJob: (job: Job) => void; onReport: () => void; canReport: boolean
  onEditProfile?: () => void
}) {
  const availability = profile.availability ?? 'available'
  const availabilityLabel = availability === 'limited' ? 'Limited availability' : availability === 'unavailable' ? 'Unavailable' : 'Available'
  return <div className="detail-backdrop creator-profile-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="creator-profile-modal" role="dialog" aria-modal="true" aria-labelledby="creator-profile-name">
      <button className="detail-close" type="button" onClick={onClose} aria-label="Close creator profile"><X size={18}/></button>
      <div className="creator-profile-heading">
        <div className={`creator-profile-avatar availability-${availability}`}>{profile.avatar_url ? <img src={profile.avatar_url} alt=""/> : <DefaultAvatar seed={profile.id}/>}</div>
        <div className="creator-profile-identity"><h2 id="creator-profile-name">{profile.display_name || 'IMVU member'}</h2><span className="creator-profile-username">@{profile.imvu_username || 'username'}</span><span className={`creator-profile-availability availability-${availability}`}>{availabilityLabel}</span>
          {onEditProfile && <div className="creator-profile-header-actions">
            <button type="button" className="post-button" onClick={onEditProfile}>Edit profile</button>
            <button type="button" className="outline-button" onClick={onClose}>Close profile</button>
          </div>}
        </div>
      </div>
      <div className="creator-profile-body">
        <section className="creator-profile-section creator-profile-bio"><h3>Bio</h3><p>{profile.bio?.trim() || 'No bio added yet.'}</p></section>
        <CreatorPortfolio userId={profile.id}/>
        <CreatorServices creatorId={profile.id} userId={raterId} onSignIn={onRequireSignIn}/>
        <div className="creator-profile-details">
        <section className="creator-profile-section creator-rating-section">
          <CreatorRatingDisplay summary={ratingSummary}/>
          <CreatorRatingControl creatorId={profile.id} creatorName={profile.display_name || 'this creator'}
            raterId={raterId} isOwnProfile={raterId === profile.id} onRequireSignIn={onRequireSignIn} onSaved={onRatingSaved}/>
        </section>
        {(profile.specialties?.length ?? 0) > 0 && <section className="creator-profile-section"><h3>Specialties</h3><div className="skill-tags">{profile.specialties!.map(item => <span key={item}>{item}</span>)}</div></section>}
        {(profile.services?.length ?? 0) > 0 && <section className="creator-profile-section"><h3>Services</h3><div className="skill-tags">{profile.services!.map(item => <span key={item}>{item}</span>)}</div></section>}
        </div>
        <section className="creator-profile-section creator-profile-jobs"><div className="creator-profile-jobs-heading"><h3>Open opportunities</h3><span>{jobs.length}</span></div>
          {jobs.length ? jobs.map(job => <button type="button" className="creator-profile-job" key={job.id} onClick={() => onOpenJob(job)}><span><strong>{job.title}</strong><small>{categoryName(job.category)}</small></span><span className="creator-profile-job-budget">{money(job)} <ArrowUpRight size={14}/></span></button>) : <p className="creator-profile-muted">No open job listings from this creator.</p>}
        </section>
      </div>
      {!onEditProfile && <div className="creator-profile-foot"><div>{canReport && <button type="button" className="outline-button" onClick={onReport}>Report profile</button>}{raterId !== profile.id && <button type="button" className="post-button" onClick={() => raterId ? onMessage(profile.id) : onRequireSignIn()}><MessageCircle size={15}/> Message</button>}<button type="button" className="outline-button" onClick={onClose}>Close profile</button></div></div>}
    </section>
  </div>
}

function ProfileEditorModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const [form, setForm] = useState<{ display_name: string; imvu_username: string; avatar_url: string; bio: string; specialties: string[]; services: string[]; availability: 'available' | 'limited' | 'unavailable' }>({ display_name: '', imvu_username: '', avatar_url: '', bio: '', specialties: [], services: [], availability: 'available' })
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null)
  const initialAvatarPathRef = useRef<string | null>(null)
  const pendingAvatarPathRef = useRef<string | null>(null)
  const [specialtyInput, setSpecialtyInput] = useState('')
  const [serviceInput, setServiceInput] = useState('')
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles')
        .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, availability')
        .eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else {
        const path = profileMediaPath(data.avatar_url)
        initialAvatarPathRef.current = path
        setForm({
          display_name: data.display_name ?? '', imvu_username: data.imvu_username ?? '',
          avatar_url: path ?? (data.avatar_url?.startsWith('http') ? data.avatar_url : ''), bio: data.bio ?? '',
          specialties: data.specialties ?? [], services: data.services ?? [], availability: data.availability ?? 'available',
        })
        if (path) {
          const { data: signed } = await supabase.storage.from('profile-media').createSignedUrl(path, 300)
          if (alive) setAvatarPreviewUrl(signed?.signedUrl ?? null)
        } else if (data.avatar_url?.startsWith('http')) setAvatarPreviewUrl(data.avatar_url)
      }
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  useEffect(() => () => {
    const pendingPath = pendingAvatarPathRef.current
    if (pendingPath && supabase) void supabase.storage.from('profile-media').remove([pendingPath])
  }, [])

  const set = (key: 'display_name' | 'imvu_username' | 'avatar_url' | 'bio', value: string) => setForm(current => ({ ...current, [key]: value }))
  function addProfileTag(field: 'specialties' | 'services') {
    const value = (field === 'specialties' ? specialtyInput : serviceInput).trim().replace(/,$/, '')
    if (!value) return
    if (form[field].some(item => item.toLowerCase() === value.toLowerCase())) {
      field === 'specialties' ? setSpecialtyInput('') : setServiceInput('')
      return
    }
    if (form[field].length >= 20) { setError(`You can add up to 20 ${field}.`); return }
    setForm(current => ({ ...current, [field]: [...current[field], value] }))
    field === 'specialties' ? setSpecialtyInput('') : setServiceInput('')
    setError('')
  }
  function removeProfileTag(field: 'specialties' | 'services', value: string) {
    setForm(current => ({ ...current, [field]: current[field].filter(item => item !== value) }))
  }

  async function uploadProfileImage(file?: File) {
    if (!file || !supabase) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WebP or GIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.')
      return
    }
    setUploading('avatar')
    setError('')
    const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' } as Record<string, string>)[file.type]
    const path = `${userId}/avatar/${crypto.randomUUID()}.${extension}`
    const { error: uploadError } = await supabase.storage.from('profile-media').upload(path, file, {
      upsert: false,
      contentType: file.type,
      cacheControl: '3600',
    })
    if (uploadError) {
      setError(uploadError.message)
      setUploading(null)
      return
    }
    const { data: signed, error: signedError } = await supabase.storage.from('profile-media').createSignedUrl(path, 300)
    if (signedError || !signed?.signedUrl) {
      await supabase.storage.from('profile-media').remove([path])
      setError(signedError?.message || 'The uploaded image could not be opened.')
      setUploading(null)
      return
    }
    const previousPendingPath = pendingAvatarPathRef.current
    if (previousPendingPath) await supabase.storage.from('profile-media').remove([previousPendingPath])
    pendingAvatarPathRef.current = path
    set('avatar_url', path)
    setAvatarPreviewUrl(signed.signedUrl)
    setUploading(null)
  }

  async function removeProfileImage() {
    if (!supabase) return
    set('avatar_url', '')
    setAvatarPreviewUrl(null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true); setError('')
    const payload = {
      display_name: form.display_name.trim(), imvu_username: form.imvu_username.trim(),
      avatar_url: form.avatar_url.trim() || null,
      bio: form.bio.trim() || null, specialties: form.specialties, services: form.services, availability: form.availability,
    }
    const { data, error: saveError } = await supabase.from('profiles').update(payload)
      .eq('id', userId)
      .select('id, display_name, imvu_username, avatar_url, bio, specialties, services, profile_visibility, availability')
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    const savedPath = payload.avatar_url
    const pathsToRemove = [initialAvatarPathRef.current, pendingAvatarPathRef.current]
      .filter((path): path is string => Boolean(path && path !== savedPath))
    if (pathsToRemove.length) await supabase.storage.from('profile-media').remove(pathsToRemove)
    initialAvatarPathRef.current = savedPath
    pendingAvatarPathRef.current = null
    onSaved(await signProfileAvatar(data as Profile))
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal profile-editor" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
      <div className="modal-top"><div><h2 id="profile-editor-title">Edit profile</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      {busy ? <p className="profile-editor-note">Loading your profile…</p> : <form onSubmit={submit}>
        <div className="profile-media-grid">
          <div className="profile-media-field">
            <span className="profile-media-label">Profile picture</span>
            <div className="profile-media-control">
              <label className="profile-media-preview avatar-preview" aria-label="Tap to add or change profile picture">
                {avatarPreviewUrl ? <img src={avatarPreviewUrl} alt="Profile preview"/> : <span className="media-prompt">Tap to add</span>}
                <input className="media-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading !== null} onChange={event => { void uploadProfileImage(event.target.files?.[0]); event.currentTarget.value = '' }}/>
              </label>
              <div className="profile-media-actions">
                {uploading === 'avatar' && <span className="profile-media-help">Uploading…</span>}
                {form.avatar_url && <button type="button" className="media-remove-button" disabled={uploading !== null} onClick={() => void removeProfileImage()}>Remove picture</button>}
                <span className="profile-media-help">Tap the picture to upload · JPG, PNG, WebP or GIF · Max 8 MB</span>
              </div>
            </div>
          </div>
        </div>
        <div className="form-two">
          <label>Display name<input value={form.display_name} onChange={event => set('display_name', event.target.value)} required maxLength={60}/></label>
          <label>IMVU username<input value={form.imvu_username} onChange={event => set('imvu_username', event.target.value)} required maxLength={30}/></label>
        </div>
        <label>Bio <span className="optional">Up to 500 characters</span><textarea value={form.bio} onChange={event => set('bio', event.target.value)} rows={4} maxLength={500} placeholder="Introduce yourself and the work you do."/></label>
        <label>Specialties <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.specialties.map(item => <span className="skill-chip" key={item}>{item}<button type="button" onClick={() => removeProfileTag('specialties', item)} aria-label={'Remove ' + item}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={specialtyInput} onChange={event => setSpecialtyInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addProfileTag('specialties') } }} enterKeyHint="enter" autoComplete="off" placeholder="e.g. Clothing textures, room design" maxLength={40}/></div></div></label>
        <label>Services <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.services.map(item => <span className="skill-chip" key={item}>{item}<button type="button" onClick={() => removeProfileTag('services', item)} aria-label={'Remove ' + item}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={serviceInput} onChange={event => setServiceInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addProfileTag('services') } }} enterKeyHint="enter" autoComplete="off" placeholder="e.g. Custom outfits, product previews" maxLength={40}/></div></div></label>
        <label>Availability<div className={`profile-availability-control availability-select-${form.availability}`}><ThemedSelect value={form.availability} onChange={value => setForm(current => ({ ...current, availability: value as 'available' | 'limited' | 'unavailable' }))} options={[{ value: 'available', label: 'Available' }, { value: 'limited', label: 'Limited availability' }, { value: 'unavailable', label: 'Unavailable' }]}/></div><span className="profile-availability-note">Shown as a status marker on your profile picture in the creator directory.</span></label>
        {error && <p className="form-error">{error}</p>}
        <div className="post-modal-foot"><p>Your email and account details are not shown on your public profile.</p><button className="post-button" disabled={saving || uploading !== null}>{uploading ? 'Uploading image…' : saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
    </section>
  </div>
}


function SettingsModal({ userId, theme, onThemeChange, onVisibilityChanged, onDeleted, onClose, onSignOut, showUnreadBadges, onBadgesChange }: { userId: string; theme: 'system' | 'light' | 'dark'; onThemeChange: (value: 'system' | 'light' | 'dark') => void; onVisibilityChanged: (value: string) => void; onDeleted: () => void; onClose: () => void; onSignOut: () => void; showUnreadBadges: boolean; onBadgesChange: (value: boolean) => void }) {
  const [visibility, setVisibility] = useState('public')
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (!supabase) { setError('Database connection is unavailable.'); setBusy(false); return }
      const { data, error: loadError } = await supabase.from('profiles').select('profile_visibility').eq('id', userId).single()
      if (!alive) return
      if (loadError) setError(loadError.message)
      else setVisibility(data.profile_visibility ?? 'public')
      setBusy(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  async function saveVisibility(next: string) {
    if (!supabase || saving || next === visibility) return
    const previous = visibility
    setVisibility(next)
    setSaving(true)
    setError('')
    setNotice('')
    const { error: saveError } = await supabase.from('profiles').update({ profile_visibility: next }).eq('id', userId)
    setSaving(false)
    if (saveError) { setVisibility(previous); setError('Couldn’t save profile visibility. Please try again.'); return }
    onVisibilityChanged(next)
    setNotice('Profile visibility saved.')
  }

  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div className="modal-top"><div><h2 id="settings-title">Settings</h2></div><button className="detail-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      <div className="settings-appearance"><h3>Appearance</h3><p>Choose how VUDesk looks on this device.</p>
        <div className="settings-theme-options" role="group" aria-label="Appearance">
          {([{ value: 'system', label: 'System', icon: Monitor }, { value: 'light', label: 'Light', icon: Sun }, { value: 'dark', label: 'Dark', icon: Moon }] as const).map(({ value, label, icon: Icon }) =>
            <button type="button" key={value} aria-pressed={theme === value} onClick={() => onThemeChange(value)}><Icon size={18}/>{label}</button>)}
        </div>
      </div>
      {busy ? <p className="profile-editor-note">Loading settings…</p> : <div className="settings-visibility">
        <h3>Privacy</h3>
        <label>Profile visibility <span className="optional">Choose whether people can find your profile in the creator directory.</span>
          <ThemedSelect value={visibility} disabled={saving} onChange={value => void saveVisibility(value)} options={[{value:'public',label:'Public in creator directory'},{value:'hidden',label:'Hidden from directory'}]}/>
        </label>
        <p className="profile-editor-note">Hiding your profile removes it from creator discovery. It does not delete your account or profile information.</p>
        {saving && <p role="status">Saving…</p>}
        {notice && <p className="settings-save-notice" role="status">{notice}</p>}
      </div>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="settings-notification-preferences">
        <h3>Notifications</h3>
        <button type="button" className="settings-switch-row" role="switch" aria-checked={showUnreadBadges} onClick={() => onBadgesChange(!showUnreadBadges)}>
          <span><strong>Unread badges</strong><small>Show counts beside Messages and Applications on this device.</small></span>
          <span className="settings-switch-track" aria-hidden="true"/>
        </button>
      </div>
      <div className="settings-session"><h3>Account</h3><button type="button" className="outline-button" onClick={onSignOut}><LogOut size={16}/> Sign out</button></div>
      <AccountDeletionSection userId={userId} onDeleted={onDeleted}/>
    </section>
  </div>
}


function AccountDeletionSection({ userId, onDeleted }: { userId: string; onDeleted: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let alive = true
    async function loadAccountEmail() {
      if (!supabase) { setError('Authentication is unavailable.'); setLoading(false); return }
      const { data, error: userError } = await supabase.auth.getUser()
      if (!alive) return
      if (userError || data.user?.id !== userId || !data.user.email) {
        setError('We could not verify the signed-in account. Please sign in again.')
      } else {
        setEmail(data.user.email)
      }
      setLoading(false)
    }
    void loadAccountEmail()
    return () => { alive = false }
  }, [userId])

  async function deleteAccount() {
    if (!supabase || busy || !email || !password) return
    setBusy(true); setError(''); setNotice('')
    try {
      // Re-authenticate with the account's existing credentials before the
      // privileged Edge Function is allowed to delete this authenticated user.
      const { error: reauthError } = await supabase.auth.signInWithPassword({ email, password })
      if (reauthError) throw new Error('The password is incorrect. Your account has not been changed.')

      const { data, error: deletionError } = await supabase.functions.invoke('process-account-deletion', { body: {} })
      if (deletionError) {
        const detail = typeof data?.error === 'string' ? data.error : ''
        throw new Error(detail || 'Account deletion could not be completed. Your account is still available; please try again.')
      }
      if (data?.status !== 'completed') {
        throw new Error(typeof data?.error === 'string' ? data.error : 'The deletion service did not confirm completion. Your account has not been signed out.')
      }

      // Remove the deleted creator from discovery and close settings before
      // ending the local session; no page reload is needed.
      onDeleted()
      setPassword('')
      await supabase.auth.signOut()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Account deletion failed. Please try again.')
      setBusy(false)
    }
  }

  return <section className="account-deletion-section">
    <div className="account-deletion-heading"><div><h3>Delete account</h3><p>Permanently delete your VUDesk account and personal profile data.</p></div></div>
    <p className="account-deletion-retention">Your profile and personal uploads will be removed, your public jobs closed, and commission listings archived. Shared conversation history and moderation evidence may be retained without your account identity.</p>
    {loading ? <p className="profile-editor-note">Loading account details…</p> : notice ? <p className="account-deletion-notice" role="status">{notice}</p> : confirming ? <div className="account-deletion-confirm">
      <strong>Confirm permanent account deletion</strong>
      <p>This action cannot be undone. Enter your current account password to verify that it is you. Deletion starts immediately after successful verification.</p>
      <label className="account-deletion-email-label">Account email<input type="email" value={email} readOnly autoComplete="username" /></label>
      <label className="account-deletion-password-label">Current password<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" placeholder="Enter your current password" required /></label>
      <div><button type="button" className="account-deletion-cancel" disabled={busy} onClick={() => { setConfirming(false); setPassword(''); setError('') }}>Keep my account</button><button type="button" className="account-deletion-submit" disabled={busy || !password.trim() || !email} onClick={() => void deleteAccount()}>{busy ? 'Deleting account…' : 'Delete my account'}</button></div>
    </div> : <button type="button" className="account-deletion-start" disabled={!email} onClick={() => { setError(''); setNotice(''); setConfirming(true) }}>Delete account</button>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>
}

function PostJobModal({ onClose, onCreated, userId, initialJob, onUpdated }: { onClose: () => void; onCreated?: (job: Job) => void; userId: string; initialJob?: Job; onUpdated?: (job: Job) => void }) {
  const [form, setForm] = useState<{ title: string; category: string; description: string; requirements: string; skills: string[]; budget_type: string; budget_min: string; budget_max: string; budget_currency: string; positions_count: string }>({ title: '', category: 'clothing_fashion', description: '', requirements: '', skills: [], budget_type: 'not_specified', budget_min: '', budget_max: '', budget_currency: 'USD', positions_count: '1' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  useEffect(() => {
    if (!initialJob) return
    setForm({ title: initialJob.title, category: initialJob.category, description: initialJob.description, requirements: initialJob.requirements ?? '', skills: initialJob.skills ?? [], budget_type: initialJob.budget_type, budget_min: initialJob.budget_min == null ? '' : String(initialJob.budget_min), budget_max: initialJob.budget_max == null ? '' : String(initialJob.budget_max), budget_currency: initialJob.budget_currency ?? 'USD', positions_count: String(initialJob.positions_count) })
  }, [initialJob?.id])
  const [skillInput, setSkillInput] = useState('')
  function addSkill() {
    const skill = skillInput.trim().replace(/,$/, '')
    if (!skill) return
    if (form.skills.some(item => item.toLowerCase() === skill.toLowerCase())) { setSkillInput(''); return }
    if (form.skills.length >= 20) { setError('You can add up to 20 skills.'); return }
    setForm(current => ({ ...current, skills: [...current.skills, skill] }))
    setSkillInput(''); setError('')
  }
  function removeSkill(skill: string) { setForm(current => ({ ...current, skills: current.skills.filter(item => item !== skill) })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!supabase) return
    setBusy(true); setError('')
    const payload = { poster_id: userId, title: form.title.trim(), category: form.category, description: form.description.trim(), requirements: form.requirements.trim() || null, skills: form.skills, budget_type: form.budget_type, budget_min: ['fixed','range'].includes(form.budget_type) ? Number(form.budget_min) : null, budget_max: form.budget_type === 'range' ? Number(form.budget_max) : null, budget_currency: ['fixed','range'].includes(form.budget_type) ? form.budget_currency : null, positions_count: Number(form.positions_count), status: 'open' }
    const columns = 'id, poster_id, title, category, description, requirements, skills, budget_type, budget_min, budget_max, budget_currency, positions_count, status, published_at, created_at'
    const result = initialJob
      ? await supabase.from('jobs').update({ title: payload.title, category: payload.category, description: payload.description, requirements: payload.requirements, skills: payload.skills, budget_type: payload.budget_type, budget_min: payload.budget_min, budget_max: payload.budget_max, budget_currency: payload.budget_currency, positions_count: payload.positions_count }).eq('id', initialJob.id).eq('poster_id', userId).select(columns).single()
      : await supabase.from('jobs').insert(payload).select(columns).single()
    if (result.error) { setError(result.error.message); setBusy(false); return }
    if (initialJob) onUpdated?.(result.data as Job)
    else onCreated?.(result.data as Job)
  }
  const set = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  return <div className="detail-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="post-modal" role="dialog" aria-modal="true">
    <div className="modal-top"><div><h2>{initialJob ? 'Edit job listing' : 'Post a job'}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
    <form onSubmit={submit}>
      <label>Job title<input value={form.title} onChange={e => set('title',e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. Custom streetwear texture artist"/></label>
      <label>Category<ThemedSelect value={form.category} onChange={v => set("category",v)} options={categories.slice(1).map(([value,label]) => ({value,label}))}/></label>
      <label>Description<textarea value={form.description} onChange={e => set('description',e.target.value)} required minLength={30} maxLength={10000} rows={5} placeholder="Describe the work and what you need."/></label>
      <label>Skills <span className="optional">Optional · Press Enter to add, up to 20</span><div className="skill-entry"><div className="skill-chip-list">{form.skills.map(skill => <span className="skill-chip" key={skill}>{skill}<button type="button" onClick={() => removeSkill(skill)} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div><div className="skill-input-row"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} enterKeyHint="enter" autoComplete="off" placeholder="e.g. Blender, texturing, Photoshop" maxLength={40}/></div></div></label>
      <label>Additional requirements <span className="optional">Optional</span><textarea value={form.requirements} onChange={e => set('requirements',e.target.value)} rows={3} maxLength={5000} placeholder="Experience level, deliverables, deadlines or other expectations."/></label>
      <div className="form-two"><label>Budget type<ThemedSelect value={form.budget_type} onChange={v => set("budget_type",v)} options={[{value:"not_specified",label:"Not specified"},{value:"negotiable",label:"Negotiable"},{value:"fixed",label:"Fixed amount"},{value:"range",label:"Range"}]}/></label><label>Creators needed<input type="number" min="1" max="100" value={form.positions_count} onChange={e => set('positions_count',e.target.value)} required/></label></div>
      {['fixed','range'].includes(form.budget_type) && <div className="form-two"><label>{form.budget_type === 'range' ? 'Minimum' : 'Amount'}<input type="number" min="0" step="0.01" value={form.budget_min} onChange={e => set('budget_min',e.target.value)} required/></label>{form.budget_type === 'range' && <label>Maximum<input type="number" min="0" step="0.01" value={form.budget_max} onChange={e => set('budget_max',e.target.value)} required/></label>}<label>Currency<ThemedSelect value={form.budget_currency} onChange={v => set("budget_currency",v)} options={["USD","NGN","EUR","GBP","CAD","AUD","ZAR","IMVU_CREDITS"].map(v => ({value:v,label:v === "IMVU_CREDITS" ? "IMVU Credits" : v}))}/></label></div>}
      {error && <p className="form-error">{error}</p>}
      <div className="post-modal-foot"><p>Listings are public for 30 days. VUDesk does not handle payments.</p><button className="post-button" disabled={busy}>{busy ? (initialJob ? 'Saving…' : 'Publishing…') : (initialJob ? 'Save changes' : 'Publish listing')} <ArrowUpRight size={16}/></button></div>
    </form>
  </section></div>
}


function ApplyModal({ job, userId, onClose, onSubmitted }: { job: Job; userId: string; onClose: () => void; onSubmitted: () => void }) {
  const [introduction, setIntroduction] = useState('')
  const [messageError, setMessageError] = useState(false)
  const [messageShake, setMessageShake] = useState(false)
  const messageRef = useRef<HTMLTextAreaElement>(null)
  const [links, setLinks] = useState([{ label: '', url: '' }])
  const [imageFiles, setImageFiles] = useState<File[]>([])
  const imagePreviews = useMemo(() => imageFiles.map(file => ({ file, url: URL.createObjectURL(file) })), [imageFiles])
  useEffect(() => () => imagePreviews.forEach(preview => URL.revokeObjectURL(preview.url)), [imagePreviews])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [submitNotice, setSubmitNotice] = useState('')
  const [existingApplication, setExistingApplication] = useState(false)
  const [checkingExistingApplication, setCheckingExistingApplication] = useState(true)

  useEffect(() => {
    let alive = true
    async function checkExistingApplication() {
      if (!supabase) { setCheckingExistingApplication(false); return }
      const { data, error: lookupError } = await supabase
        .from('job_applications')
        .select('id')
        .eq('job_id', job.id)
        .eq('applicant_id', userId)
        .neq('status', 'withdrawn')
        .limit(1)
        .maybeSingle()
      if (!alive) return
      if (!lookupError && data) setExistingApplication(true)
      setCheckingExistingApplication(false)
    }
    void checkExistingApplication()
    return () => { alive = false }
  }, [job.id, userId])

  function updateLink(index: number, field: 'label' | 'url', value: string) {
    setLinks(current => current.map((link, i) => i === index ? { ...link, [field]: value } : link))
  }
  function addImageFiles(fileList: FileList | null) {
    if (!fileList) return
    const selected = Array.from(fileList)
    const invalidType = selected.find(file => !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type))
    if (invalidType) { setError('Use JPG, PNG, WebP or GIF images.'); return }
    if (selected.some(file => file.size > 5 * 1024 * 1024)) { setError('Each work image must be 5 MB or smaller.'); return }
    if (imageFiles.length + selected.length > 5) { setError('You can attach up to 5 work images.'); return }
    setError('')
    setImageFiles(current => [...current, ...selected])
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!introduction.trim()) {
      setMessageError(true)
      setMessageShake(true)
      messageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      window.setTimeout(() => messageRef.current?.focus(), 250)
      window.setTimeout(() => setMessageShake(false), 520)
      return
    }
    if (job.poster_id === userId) { setError('You cannot apply to your own job listing.'); return }
    if (existingApplication) { setError("You've already applied to this listing. You can't apply again unless your previous application is withdrawn."); return }
    if (!supabase) { setError('Database connection is unavailable.'); return }
    const attachedLinks = links
      .map(link => ({ label: link.label.trim(), url: link.url.trim() }))
      .filter(link => link.url)
    const invalidLink = attachedLinks.find(link => {
      try { const parsed = new URL(link.url); return !['http:', 'https:'].includes(parsed.protocol) }
      catch { return true }
    })
    if (invalidLink) { setError('Enter a valid website link beginning with https:// or http://.'); return }
    setBusy(true); setError('')
    const { data: application, error: submitError } = await supabase.from('job_applications').insert({
      job_id: job.id,
      applicant_id: userId,
      introduction: introduction.trim(),
    }).select('id').single()
    if (submitError || !application) {
      const isDuplicateApplication = submitError?.code === '23505' ||
        submitError?.message.includes('job_applications_one_nonwithdrawn_per_applicant')
      setError(isDuplicateApplication
        ? "You've already applied to this listing. You can't apply again unless your previous application is withdrawn."
        : 'Your application could not be submitted. Please try again.')
      setBusy(false)
      return
    }

    const notices: string[] = []
    if (attachedLinks.length) {
      const { error: linksError } = await supabase.from('job_application_links').insert(
        attachedLinks.map(link => ({
          application_id: application.id,
          link_type: /portfolio|work|gallery/i.test(link.label) ? 'portfolio' : 'external',
          label: link.label || null,
          url: link.url,
        }))
      )
      if (linksError) notices.push('Your application was submitted, but we could not attach the external links.')
    }

    if (imageFiles.length) {
      const storage = supabase.storage.from('application-media')
      const uploadedPaths: string[] = []
      const mediaRows: { application_id: string; applicant_id: string; storage_path: string; file_name: string; content_type: string; file_size: number }[] = []
      let imageUploadError = ''
      for (const [index, file] of imageFiles.entries()) {
        const path = `${userId}/${application.id}/${crypto.randomUUID()}-${index}`
        const { error: uploadError } = await storage.upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false })
        if (uploadError) { imageUploadError = uploadError.message; break }
        uploadedPaths.push(path)
        mediaRows.push({
          application_id: application.id,
          applicant_id: userId,
          storage_path: path,
          file_name: file.name.slice(0, 255),
          content_type: file.type,
          file_size: file.size,
        })
      }
      if (!imageUploadError && mediaRows.length) {
        const { error: mediaError } = await supabase.from('job_application_media').insert(mediaRows)
        if (mediaError) imageUploadError = mediaError.message
      }
      if (imageUploadError) {
        if (uploadedPaths.length) await storage.remove(uploadedPaths)
        notices.push('Your application was submitted, but the work images could not be attached. Use VUDesk messages to discuss your application.')
      }
    }

    if (notices.length) setSubmitNotice(notices.join(' '))
    setSubmitted(true)
    setBusy(false)
  }
  return <div className="detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="post-modal apply-modal" role="dialog" aria-modal="true" aria-labelledby="apply-title">
      {submitted ? <div className="apply-success">
        <div className="apply-success-mark"><ArrowUpRight size={22}/></div>
        
        <h2 id="apply-title">You're on the list.</h2>
        <p>Your application for <strong>{job.title}</strong> has been sent to the job poster. If they're interested, you'll be able to connect and discuss the project together.</p>
        {submitNotice && <p className="apply-partial-notice">{submitNotice}</p>}
        <button className="post-button" onClick={onSubmitted}>Done <ArrowUpRight size={16}/></button>
      </div> : <>
        <div className="modal-top"><div><h2 id="apply-title">{job.title}</h2></div><button className="detail-close" onClick={onClose}><X size={18}/></button></div>
        <p className="apply-hint">Make your case for this project. Your VUDesk profile is included automatically, so focus on the experience and work that make you a good fit.</p>
        {existingApplication && <p className="form-error" role="status">You've already applied to this listing. You can't apply again unless your previous application is withdrawn.</p>}
        <form onSubmit={submit}>
          <div className="apply-section-heading"><span>01</span><div><strong>Your message</strong><small>Tell the poster why you're right for this job.</small></div></div>
          <label>Cover letter <span className="optional">Required · up to 1,000 characters</span><textarea ref={messageRef} className={`apply-cover-letter${messageError ? ' apply-field-invalid' : ''}${messageShake ? ' apply-field-shake' : ''}`} value={introduction} onChange={event => { setIntroduction(event.target.value); if (event.target.value.trim()) setMessageError(false) }} minLength={1} maxLength={1000} rows={7} aria-invalid={messageError} aria-describedby={messageError ? 'apply-message-error' : undefined} placeholder="Tell the job poster why you're interested and what you can bring to the project."/>{messageError && <span className="apply-field-error" id="apply-message-error" role="alert">Add a message before submitting your application.</span>}</label>
          <div className="apply-character-count" aria-live="polite">{1000 - introduction.length} characters left</div>
          <div className="apply-section-heading"><span>02</span><div><strong>Show your work</strong><small>Optional · Upload up to 5 images, with links as an extra option.</small></div></div>
          <div className="apply-work-upload">
            <div className="apply-image-grid">
              {imagePreviews.map((preview, index) => <div className="apply-image-preview" key={preview.url}>
                <img src={preview.url} alt={preview.file.name}/>
                <span title={preview.file.name}>{preview.file.name}</span>
                <button type="button" aria-label={`Remove ${preview.file.name}`} onClick={() => setImageFiles(current => current.filter((_, i) => i !== index))}><X size={14}/></button>
              </div>)}
              {imageFiles.length < 5 && <label className="apply-image-picker">
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={event => { addImageFiles(event.currentTarget.files); event.currentTarget.value = '' }}/>
                <Plus size={19}/><strong>Add work images</strong><small>JPG, PNG, WebP or GIF · Up to 5 MB each</small>
              </label>}
            </div>
            <p className="apply-upload-privacy">Images are private and visible only to you and the job poster.</p>
          </div>
          <div className="apply-links">
            <div className="apply-link-extra">Or add an external portfolio link <span className="optional">Optional</span></div>
            {links.map((link, index) => <div className="apply-link-row" key={index}>
              <div className="apply-link-fields">
                <input aria-label={`Link ${index + 1} label`} value={link.label} onChange={event => updateLink(index, 'label', event.target.value)} maxLength={120} placeholder="Label (e.g. Full portfolio)"/>
                <input aria-label={`Link ${index + 1} URL`} value={link.url} onChange={event => updateLink(index, 'url', event.target.value)} type="url" placeholder="https://"/>
              </div>
              {links.length > 1 && <button className="apply-remove-link" type="button" aria-label="Remove link" onClick={() => setLinks(current => current.filter((_, i) => i !== index))}><X size={15}/></button>}
            </div>)}
            {links.length < 3 && <button className="apply-add-link" type="button" onClick={() => setLinks(current => [...current, { label: '', url: '' }])}><Plus size={15}/> Add another link</button>}
          </div>
          <div className="apply-timing-note"><strong>Discuss the timeline later.</strong><span>Start dates, deadlines and availability are best agreed directly between you and the job poster if they want to move forward.</span></div>
          {error && <p className="form-error">{error}</p>}
          <div className="post-modal-foot"><p>Your application, images and links are visible only to you and the job poster.</p><button className="post-button" disabled={busy || checkingExistingApplication || existingApplication}>{busy ? 'Submitting…' : checkingExistingApplication ? 'Checking…' : existingApplication ? 'Already applied' : 'Send application'} <ArrowUpRight size={16}/></button></div>
        </form>
      </>}
    </section>
  </div>
}
