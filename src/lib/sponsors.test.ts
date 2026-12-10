import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SPONSORS } from './sponsors'

describe('SPONSORS', () => {
  it('points every sponsor at a logo file that exists', () => {
    for (const sponsor of SPONSORS) {
      expect(existsSync(join(process.cwd(), 'public', sponsor.logo)), sponsor.logo).toBe(true)
    }
  })

  it('lists sponsors alphabetically with unique keys', () => {
    const names = SPONSORS.map((s) => s.name)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
    expect(new Set(SPONSORS.map((s) => s.key)).size).toBe(SPONSORS.length)
  })
})
