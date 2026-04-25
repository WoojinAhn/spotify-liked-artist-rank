import { NextRequest, NextResponse } from 'next/server'
import { getAccessToken } from '@/lib/auth'
import { fetchAllLiked, fetchSinceDiff } from '@/lib/fetcher'
import { readJson, writeJson } from '@/lib/storage'
import type { Cache } from '@/lib/types'

export async function POST(req: NextRequest) {
  const token = await getAccessToken()
  if (!token) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 })

  const mode = (await req.json().catch(() => ({}))).mode as 'full' | 'diff' | undefined
  const cached = await readJson<Cache>('liked.json')
  const now = new Date().toISOString()

  if (mode === 'full' || !cached || cached.tracks.length === 0) {
    const tracks = await fetchAllLiked(token)
    const next: Cache = { fetched_at: now, tracks }
    await writeJson('liked.json', next)
    return NextResponse.json({ added: tracks.length, total: tracks.length, fetched_at: now })
  }

  const lastAddedAt = cached.tracks[0]?.added_at ?? '1970-01-01T00:00:00Z'
  const fresh = await fetchSinceDiff(token, lastAddedAt)
  const merged: Cache = { fetched_at: now, tracks: [...fresh, ...cached.tracks] }
  await writeJson('liked.json', merged)
  return NextResponse.json({ added: fresh.length, total: merged.tracks.length, fetched_at: now })
}
