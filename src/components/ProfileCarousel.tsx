import { creators } from '../data'
import ProfileCard from './ProfileCard'

export default function ProfileCarousel() {
  const centre = Math.floor(creators.length / 2)

  return (
    <div className="carousel" role="group" aria-label="Featured creators">
      {creators.map((creator, index) => (
        <ProfileCard key={creator.id} creator={creator} offset={index - centre} />
      ))}
    </div>
  )
}
