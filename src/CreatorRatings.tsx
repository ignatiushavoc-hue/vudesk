import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { supabase } from './lib/supabase'

export type CreatorRatingSummary = { count: number; average: number }
export type CreatorRatingMap = Record<string, CreatorRatingSummary>

export function CreatorRatingDisplay({ summary, compact = false }: {
  summary?: CreatorRatingSummary
  compact?: boolean
}) {
  if (!summary?.count) return <span className={`creator-rating-display is-empty${compact ? ' is-compact' : ''}`}>No ratings yet</span>
  return <span className={`creator-rating-display${compact ? ' is-compact' : ''}`} aria-label={`${summary.average.toFixed(1)} out of 5 stars from ${summary.count} ${summary.count === 1 ? 'rating' : 'ratings'}`}>
    <Star size={14} fill="currentColor" aria-hidden="true"/>
    <strong>{summary.average.toFixed(1)}</strong>
    <span>({summary.count})</span>
  </span>
}

export function CreatorRatingControl({ creatorId, creatorName, raterId, isOwnProfile, onRequireSignIn, onSaved }: {
  creatorId: string
  creatorName: string
  raterId: string | null
  isOwnProfile: boolean
  onRequireSignIn: () => void
  onSaved: () => void
}) {
  const [rating, setRating] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    async function loadRating() {
      if (!raterId || !supabase || isOwnProfile) { setRating(null); setLoading(false); return }
      setLoading(true)
      const { data, error: loadError } = await supabase.from('creator_ratings')
        .select('rating').eq('creator_id', creatorId).eq('rater_id', raterId).maybeSingle()
      if (!active) return
      if (loadError) setError('Your rating could not be loaded.')
      else setRating(data?.rating ?? null)
      setLoading(false)
    }
    void loadRating()
    return () => { active = false }
  }, [creatorId, raterId, isOwnProfile])

  async function saveRating(value: number) {
    if (!raterId) { onRequireSignIn(); return }
    if (!supabase || saving || isOwnProfile) return
    setSaving(true)
    setError('')
    setNotice('')
    const { error: saveError } = await supabase.rpc('submit_creator_rating', {
      p_creator_id: creatorId,
      p_rating: value,
    })
    if (saveError) setError('That rating didn’t save. Please try again.')
    else {
      setRating(value)
      setNotice('Your rating is saved. You can change it any time.')
      onSaved()
    }
    setSaving(false)
  }

  return <section className="creator-rating-control" aria-labelledby={`creator-rating-title-${creatorId}`}>
    <div className="creator-rating-heading">
      <h3 id={`creator-rating-title-${creatorId}`}>Creator rating</h3>
      {loading ? <span className="creator-rating-hint">Loading your rating…</span> : rating
        ? <span className="creator-rating-hint">You rated {rating} out of 5</span>
        : <span className="creator-rating-hint">Rate {creatorName}</span>}
    </div>
    <p className="creator-rating-note">Community ratings aren’t verified against completed work.</p>
    {isOwnProfile ? <p className="creator-rating-hint">You can’t rate your own profile.</p> : <div className="creator-rating-stars" role="group" aria-label={`Rate ${creatorName}`}>
      {[1, 2, 3, 4, 5].map(value => <button type="button" key={value}
        className={rating !== null && value <= rating ? 'is-selected' : ''}
        disabled={!raterId || loading || saving}
        aria-label={`Rate ${creatorName} ${value} out of 5 stars`}
        aria-pressed={rating === value}
        onClick={() => void saveRating(value)}>
        <Star size={22} fill={rating !== null && value <= rating ? 'currentColor' : 'none'} aria-hidden="true"/>
      </button>)}
      {!raterId && <button type="button" className="creator-rating-sign-in" onClick={onRequireSignIn}>Sign in to rate</button>}
    </div>}
    {error && <p className="creator-rating-message is-error" role="alert">{error}</p>}
    {notice && <p className="creator-rating-message" role="status">{notice}</p>}
    {saving && <p className="creator-rating-message" role="status">Saving your rating…</p>}
  </section>
}
