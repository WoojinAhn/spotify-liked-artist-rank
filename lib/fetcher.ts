import type { Track } from '@/lib/types'

const API = 'https://api.spotify.com/v1'

type SpotifySavedTracksPage = {
  items: { added_at: string; track: SpotifyTrack }[]
  next: string | null
  total: number
}

type SpotifyTrack = {
  id: string
  name: string
  album: { id: string; name: string }
  artists: { id: string; name: string }[]
}

async function get(url: string, token: string): Promise<Response> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    if (res.status !== 429) return res
    const wait = Number(res.headers.get('retry-after') ?? 1) * 1000
    await new Promise((r) => setTimeout(r, wait))
  }
  throw new Error('rate-limited too many times')
}

function toTrack(added_at: string, t: SpotifyTrack): Track {
  return {
    id: t.id,
    name: t.name,
    added_at,
    album: { id: t.album.id, name: t.album.name },
    artists: t.artists.map((a) => ({ id: a.id, name: a.name })),
  }
}

export async function fetchAllLiked(
  token: string,
  onProgress?: (fetched: number, total: number) => void
): Promise<Track[]> {
  const all: Track[] = []
  let url: string | null = `${API}/me/tracks?limit=50&offset=0`
  let total = 0
  while (url) {
    const res = await get(url, token)
    if (!res.ok) throw new Error(`Spotify ${res.status}: ${await res.text()}`)
    const page = (await res.json()) as SpotifySavedTracksPage
    total = page.total
    for (const item of page.items) all.push(toTrack(item.added_at, item.track))
    onProgress?.(all.length, total)
    url = page.next
  }
  return all
}

export async function fetchSinceDiff(token: string, lastAddedAt: string): Promise<Track[]> {
  const fresh: Track[] = []
  let url: string | null = `${API}/me/tracks?limit=50&offset=0`
  while (url) {
    const res = await get(url, token)
    if (!res.ok) throw new Error(`Spotify ${res.status}: ${await res.text()}`)
    const page = (await res.json()) as SpotifySavedTracksPage
    let stop = false
    for (const item of page.items) {
      if (item.added_at <= lastAddedAt) {
        stop = true
        break
      }
      fresh.push(toTrack(item.added_at, item.track))
    }
    if (stop) break
    url = page.next
  }
  return fresh
}
