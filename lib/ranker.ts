import type { Track, Artist } from '@/lib/types'

export function rankArtists(tracks: Track[]): Artist[] {
  const buckets = new Map<string, Artist>()

  for (const track of tracks) {
    for (const artist of track.artists) {
      let bucket = buckets.get(artist.id)
      if (!bucket) {
        bucket = { id: artist.id, name: artist.name, count: 0, tracks: [] }
        buckets.set(artist.id, bucket)
      }
      if (bucket.tracks.some((t) => t.id === track.id)) continue
      bucket.tracks.push(track)
      bucket.count += 1
    }
  }

  return [...buckets.values()].sort((a, b) =>
    b.count !== a.count ? b.count - a.count : a.name.localeCompare(b.name)
  )
}
