/**
 * The tournament's sponsors, in alphabetical order so no one is ranked above
 * another. Logos live in `public/brand/sponsors` as transparent PNGs cut from
 * the artwork each sponsor supplied; they are dark artwork, so every surface
 * that shows them puts them on white.
 */
export type Sponsor = {
  key: string
  name: string
  logo: string
  width: number
  height: number
}

export const SPONSORS: readonly Sponsor[] = [
  {
    key: 'afcs',
    name: 'Australian-Filipino Community Services',
    logo: '/brand/sponsors/afcs.png',
    width: 600,
    height: 587,
  },
  {
    key: 'burn-images',
    name: 'Burn Images Photography',
    logo: '/brand/sponsors/burn-images.png',
    width: 575,
    height: 600,
  },
  { key: 'chef-jay', name: 'Chef Jay', logo: '/brand/sponsors/chef-jay.png', width: 900, height: 431 },
  { key: 'zane', name: 'Zane', logo: '/brand/sponsors/zane.png', width: 900, height: 542 },
]

export const SPONSORS_HEADING = 'Proudly supported by'
