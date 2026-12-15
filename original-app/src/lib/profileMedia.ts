import { supabase } from './supabase'

export type ProfileMediaRecord = { avatar_url: string | null }

export function profileMediaPath(value: string | null): string | null {
  if (!value) return null
  const marker = '/storage/v1/object/public/profile-media/'
  const index = value.indexOf(marker)
  if (index < 0 && /^https?:\/\//i.test(value)) return null
  const path = index >= 0 ? value.slice(index + marker.length) : value
  return path.split('?')[0].replace(/^\/+/, '') || null
}

export async function signProfileAvatar<T extends ProfileMediaRecord>(profile: T): Promise<T> {
  const path = profileMediaPath(profile.avatar_url)
  if (!path || !supabase) return profile
  const { data, error } = await supabase.storage.from('profile-media').createSignedUrl(path, 3600)
  return { ...profile, avatar_url: error ? null : data.signedUrl }
}

export async function signProfileAvatars<T extends ProfileMediaRecord>(profiles: T[]): Promise<T[]> {
  if (!supabase) return profiles
  const paths = [...new Set(profiles.map(profile => profileMediaPath(profile.avatar_url)).filter((path): path is string => Boolean(path)))]
  if (!paths.length) return profiles
  const { data, error } = await supabase.storage.from('profile-media').createSignedUrls(paths, 3600)
  if (error) return profiles.map(profile => profileMediaPath(profile.avatar_url) ? { ...profile, avatar_url: null } : profile)
  const urls = new Map<string, string>()
  ;(data ?? []).forEach(item => {
    if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl)
  })
  return profiles.map(profile => {
    const path = profileMediaPath(profile.avatar_url)
    return path ? { ...profile, avatar_url: urls.get(path) ?? null } : profile
  })
}
