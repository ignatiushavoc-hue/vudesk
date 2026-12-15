import { ArrowRight } from 'lucide-react'
import Button from './Button'
import ProfileCarousel from './ProfileCarousel'

export default function Hero() {
  return (
    <section className="hero">
      <h1 className="heading">
        Got A Project?
        <br />
        Find <span className="accent">Your People</span>
      </h1>
      <p className="hero__lead">
        Looking for someone to bring your next IMVU idea to life?
        <br />
        Or got skills you&rsquo;re ready to put to work? There&rsquo;s a place for both.
      </p>
      <div className="hero__actions">
        <Button icon={<ArrowRight size={15} strokeWidth={2.2} />}>
          Find Creators
        </Button>
        <Button variant="outline">Explore Jobs</Button>
      </div>

      <ProfileCarousel />

      <p className="hero__caption">Your next collab could start here</p>
    </section>
  )
}
