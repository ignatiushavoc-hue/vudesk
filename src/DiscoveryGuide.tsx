import { ArrowUpRight, BriefcaseBusiness, UsersRound } from 'lucide-react'

export default function DiscoveryGuide({ creators, onNavigate }: {
  creators: boolean
  onNavigate: () => void
}) {
  const Icon = creators ? BriefcaseBusiness : UsersRound
  return <aside className="discovery-guide">
    <div className="discovery-guide-icon"><Icon size={20} strokeWidth={1.8}/></div>
    <div>
      <p className="discovery-guide-label">{creators ? 'For creators' : 'For clients'}</p>
      <h2>{creators ? 'Looking for work?' : 'Looking for a creator?'}</h2>
      <button type="button" onClick={onNavigate}>
        {creators ? 'Browse jobs' : 'Browse creators'} <ArrowUpRight size={16}/>
      </button>
    </div>
  </aside>
}
