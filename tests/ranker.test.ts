import { describe, it, expect } from 'vitest'
import { rankArtists } from '@/lib/ranker'
import type { Track } from '@/lib/types'

const t = (
  id: string,
  artists: { id: string; name: string }[],
  added_at = '2026-01-01T00:00:00Z'
): Track => ({
  id,
  name: `track-${id}`,
  added_at,
  album: { id: 'a1', name: 'Album' },
  artists,
})

describe('rankArtists', () => {
  it('returns empty for empty input', () => {
    expect(rankArtists([])).toEqual([])
  })

  it('counts a single track by its sole artist', () => {
    const result = rankArtists([t('1', [{ id: 'iu', name: 'IU' }])])
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ id: 'iu', name: 'IU', count: 1 })
    expect(result[0].tracks).toHaveLength(1)
  })

  it('credits every artist on a multi-artist track', () => {
    const result = rankArtists([
      t('1', [
        { id: 'drake', name: 'Drake' },
        { id: 'future', name: 'Future' },
      ]),
    ])
    expect(result.map((a) => a.id).sort()).toEqual(['drake', 'future'])
    expect(result.every((a) => a.count === 1)).toBe(true)
  })

  it('sorts by count desc, then by name asc as tiebreaker', () => {
    const tracks: Track[] = [
      t('1', [{ id: 'a', name: 'Zelda' }]),
      t('2', [{ id: 'a', name: 'Zelda' }]),
      t('3', [{ id: 'b', name: 'Aaron' }]),
      t('4', [{ id: 'c', name: 'Beth' }]),
    ]
    const result = rankArtists(tracks)
    expect(result.map((a) => a.name)).toEqual(['Zelda', 'Aaron', 'Beth'])
  })

  it('dedupes a track id within a single artist bucket', () => {
    const dup = t('1', [{ id: 'iu', name: 'IU' }])
    const result = rankArtists([dup, dup])
    expect(result[0].count).toBe(1)
    expect(result[0].tracks).toHaveLength(1)
  })

  it('counts the same track separately for two distinct artists', () => {
    const track = t('1', [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ])
    const result = rankArtists([track])
    expect(result).toHaveLength(2)
    expect(result.every((a) => a.count === 1)).toBe(true)
  })
})
