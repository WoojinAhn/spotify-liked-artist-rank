import { NextResponse } from 'next/server'
import { readJson } from '@/lib/storage'
import { rankArtists } from '@/lib/ranker'
import type { Cache } from '@/lib/types'

export async function GET() {
  const cache = await readJson<Cache>('liked.json')
  if (!cache) return NextResponse.json({ artists: [], total: 0, fetched_at: null })
  const artists = rankArtists(cache.tracks)
  return NextResponse.json({
    artists,
    total: cache.tracks.length,
    fetched_at: cache.fetched_at,
  })
}
