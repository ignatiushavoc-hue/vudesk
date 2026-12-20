import type { WorkspacePage } from './WorkspaceSidebar'

const paths: Record<WorkspacePage, string> = {
  home: '/',
  jobs: '/jobs',
  talent: '/creators',
  how: '/using-vudesk',
  'commission-board': '/commission-board',
  applications: '/applications',
  messages: '/messages',
  commissions: '/commissions',
  moderation: '/moderation',
  portfolio: '/portfolio',
  'my-jobs': '/my-jobs',
  privacy: '/privacy',
  terms: '/terms',
  copyright: '/copyright',
}

export const pagePath = (page: WorkspacePage) => paths[page]

export function pageFromPath(path: string): WorkspacePage | undefined {
  const normalized = path.replace(/\/+$/, '') || '/'
  return (Object.keys(paths) as WorkspacePage[]).find(page => paths[page] === normalized)
}

export function legacyPage(hash: string): WorkspacePage | undefined {
  const value = hash.replace(/^#/, '') as WorkspacePage
  return Object.prototype.hasOwnProperty.call(paths, value) ? value : undefined
}
