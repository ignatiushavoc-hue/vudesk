import { Star } from 'lucide-react'
import type { Creator } from '../data'

interface ProfileCardProps {
  creator: Creator
  /** Distance from the centre card: -2, -1, 0, 1, 2 */
  offset: number
}

export default function ProfileCard({ creator, offset }: ProfileCardProps) {
  const isFeatured = offset === 0

  return (
    <article
      className={`profile-card profile-card--${isFeatured ? 'featured' : 'side'}`}
      data-offset={offset}
      aria-hidden={isFeatured ? undefined : true}
    >
      <span className="profile-card__badge">
        <i aria-hidden="true" />
        Available
      </span>

      <img className="profile-card__avatar" src={creator.avatar} alt="" />

      <h3 className="profile-card__name">{creator.name}</h3>
      <p className="profile-card__handle">{creator.handle}</p>

      <ul className="profile-card__tags">
        {creator.tags.map((tag) => (
          <li key={tag}>{tag}</li>
        ))}
      </ul>

      <p className="profile-card__rating">
        <Star size={15} fill="currentColor" strokeWidth={0} />
        {creator.rating.toFixed(1)}
      </p>
      <p className="profile-card__reviews">{creator.reviews} reviews</p>

      <div className="profile-card__works">
        {creator.works.map((src, i) => (
          <img key={i} src={src} alt="" />
        ))}
      </div>
    </article>
  )
}
