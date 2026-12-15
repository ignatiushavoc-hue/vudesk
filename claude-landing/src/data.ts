export interface Creator {
  id: string
  name: string
  handle: string
  avatar: string
  tags: string[]
  rating: number
  reviews: number
  works: string[]
}

const works = [
  '/images/work-1.jpg',
  '/images/work-2.jpg',
  '/images/work-3.jpg',
]

/** Order matters: index 2 is the featured (centre) card. */
export const creators: Creator[] = [
  {
    id: 'cielo-a',
    name: 'El Cielo',
    handle: '@cielogotbanned',
    avatar: '/images/avatar-cielo.jpg',
    tags: ['Graphics', 'Editing'],
    rating: 3.9,
    reviews: 102,
    works: [works[1], works[2], works[0]],
  },
  {
    id: 'cielo-b',
    name: 'El Cielo',
    handle: '@cielogotbanned',
    avatar: '/images/avatar-cielo.jpg',
    tags: ['Graphics', 'Editing'],
    rating: 3.9,
    reviews: 102,
    works: [works[2], works[0], works[1]],
  },
  {
    id: 'lumimesh',
    name: 'LumiMesh',
    handle: '@lumimesh',
    avatar: '/images/avatar-lumimesh.jpg',
    tags: ['Animating', '3D Modelling'],
    rating: 4.8,
    reviews: 198,
    works,
  },
  {
    id: 'vaeh-a',
    name: 'VaehEdits',
    handle: '@vaebvaeh',
    avatar: '/images/avatar-vaeh.jpg',
    tags: ['Photo Editing', 'Texturing'],
    rating: 4.2,
    reviews: 92,
    works: [works[2], works[1], works[0]],
  },
  {
    id: 'vaeh-b',
    name: 'VaehEdits',
    handle: '@vaebvaeh',
    avatar: '/images/avatar-vaeh.jpg',
    tags: ['Photo Editing', 'Texturing'],
    rating: 4.2,
    reviews: 92,
    works: [works[0], works[2], works[1]],
  },
]

export const categories = [
  'Clothing & Textures',
  'Room Design',
  'Graphics & Editing',
  '3D Modelling',
  'Animation',
  'Other Creative Work',
]

export const inspirationRows: string[][] = [
  [1, 2, 3, 4, 5].map((n) => `/images/insp-${n}.jpg`),
  [6, 7, 8, 9, 10].map((n) => `/images/insp-${n}.jpg`),
]
