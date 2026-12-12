/**
 * The meme slide on the hall TV: one picture each time the slide comes up.
 *
 * The files live in `public/tv/memes`. To add one, drop the file there and add
 * a line here. To drop one, delete its line. With an empty list the slide
 * leaves the rotation.
 */
export interface TvMeme {
  src: string
  width: number
  height: number
}

export const TV_MEMES: readonly TvMeme[] = [
  { src: '/tv/memes/meme-01.jpg', width: 736, height: 1412 },
  { src: '/tv/memes/meme-02.jpg', width: 736, height: 736 },
  { src: '/tv/memes/meme-03.jpg', width: 1402, height: 1122 },
  { src: '/tv/memes/meme-04.jpg', width: 415, height: 739 },
  { src: '/tv/memes/meme-05.jpg', width: 694, height: 636 },
  { src: '/tv/memes/meme-06.jpg', width: 334, height: 598 },
  { src: '/tv/memes/meme-07.jpg', width: 1402, height: 1122 },
  { src: '/tv/memes/meme-08.jpg', width: 408, height: 490 },
  { src: '/tv/memes/meme-09.jpg', width: 415, height: 739 },
  { src: '/tv/memes/meme-10.jpg', width: 1086, height: 1448 },
  { src: '/tv/memes/meme-11.jpg', width: 399, height: 501 },
  { src: '/tv/memes/meme-12.jpg', width: 577, height: 433 },
  { src: '/tv/memes/meme-13.jpg', width: 564, height: 544 },
  { src: '/tv/memes/meme-14.jpg', width: 399, height: 501 },
  { src: '/tv/memes/meme-15.jpg', width: 1122, height: 1402 },
  { src: '/tv/memes/meme-16.jpg', width: 1080, height: 863 },
  { src: '/tv/memes/meme-17.jpg', width: 600, height: 400 },
  { src: '/tv/memes/meme-18.jpg', width: 340, height: 608 },
  { src: '/tv/memes/meme-19.jpg', width: 500, height: 500 },
]

/**
 * Which meme to show on a given turn of the slide. Turns count up from zero
 * for as long as the screen stays open, so the list plays in order and then
 * starts again.
 */
export function memeForTurn(turn: number, memes: readonly TvMeme[] = TV_MEMES): TvMeme | null {
  if (memes.length === 0) return null
  const safe = Number.isFinite(turn) ? Math.max(0, Math.floor(turn)) : 0
  return memes[safe % memes.length]
}
