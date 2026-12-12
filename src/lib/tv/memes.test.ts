import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { memeForTurn, TV_MEMES } from './memes'

describe('memeForTurn', () => {
  const memes = [
    { src: '/a.jpg', width: 1, height: 1 },
    { src: '/b.jpg', width: 1, height: 1 },
    { src: '/c.jpg', width: 1, height: 1 },
  ]

  it('shows a different meme on each turn, then starts again', () => {
    expect([0, 1, 2, 3, 4].map((turn) => memeForTurn(turn, memes)?.src)).toEqual(['/a.jpg', '/b.jpg', '/c.jpg', '/a.jpg', '/b.jpg'])
  })

  it('returns nothing when there are no memes', () => {
    expect(memeForTurn(0, [])).toBeNull()
  })

  it('copes with a bad turn number', () => {
    expect(memeForTurn(-3, memes)?.src).toBe('/a.jpg')
    expect(memeForTurn(Number.NaN, memes)?.src).toBe('/a.jpg')
    expect(memeForTurn(1.9, memes)?.src).toBe('/b.jpg')
  })
})

describe('TV_MEMES', () => {
  it('lists only files that exist, each once', () => {
    expect(new Set(TV_MEMES.map((meme) => meme.src)).size).toBe(TV_MEMES.length)
    for (const meme of TV_MEMES) {
      expect(existsSync(join(process.cwd(), 'public', meme.src)), meme.src).toBe(true)
    }
  })
})
