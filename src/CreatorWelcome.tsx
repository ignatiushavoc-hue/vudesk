import { ArrowRight, BriefcaseBusiness, ImagePlus, UserRound, UsersRound, X } from 'lucide-react'

export default function CreatorWelcome({ onClose, onEditProfile, onAddWork, onListService, onFindCreators, onPostJob }: {
  onClose: () => void
  onEditProfile: () => void
  onAddWork: () => void
  onListService: () => void
  onFindCreators: () => void
  onPostJob: () => void
}) {
  return <div className="detail-backdrop creator-welcome-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="creator-welcome" role="dialog" aria-modal="true" aria-labelledby="creator-welcome-title">
      <button className="detail-close" type="button" onClick={onClose} aria-label="Close welcome panel"><X size={18}/></button>
      <span className="creator-welcome-kicker">Welcome to VUDesk</span>
      <h2 id="creator-welcome-title">What brings you here?</h2>
      <p>Choose a starting point. You can use both sides of VUDesk whenever you need them.</p>
      <div className="creator-welcome-options">
        <section>
          <div className="creator-welcome-option-heading"><UserRound size={20}/><h3>I create for IMVU</h3></div>
          <p>Show your work and make it easier for clients to find you.</p>
          <button type="button" className="creator-welcome-action" onClick={onEditProfile}><UserRound size={17}/> Edit profile <ArrowRight size={16}/></button>
          <button type="button" className="creator-welcome-action" onClick={onAddWork}><ImagePlus size={17}/> Add portfolio work <ArrowRight size={16}/></button>
          <button type="button" className="creator-welcome-action landing-primary" onClick={onListService}><BriefcaseBusiness size={17}/> List a service <ArrowRight size={16}/></button>
        </section>
        <section>
          <div className="creator-welcome-option-heading"><UsersRound size={20}/><h3>I need creative work</h3></div>
          <p>Browse creator portfolios or post a project for people to apply to.</p>
          <button type="button" className="creator-welcome-action" onClick={onFindCreators}><UsersRound size={17}/> Find creators <ArrowRight size={16}/></button>
          <button type="button" className="creator-welcome-action landing-primary" onClick={onPostJob}><BriefcaseBusiness size={17}/> Post a job <ArrowRight size={16}/></button>
        </section>
      </div>
      <button type="button" className="creator-welcome-skip" onClick={onClose}>I’ll do this later</button>
    </section>
  </div>
}
