'use client'

import type { Artist } from '@/lib/types'

export default function ArtistDetail({ artist }: { artist: Artist | null }) {
  if (!artist) {
    return (
      <section className="flex flex-1 items-center justify-center text-zinc-500">
        Select an artist
      </section>
    )
  }
  const sorted = [...artist.tracks].sort((a, b) => b.added_at.localeCompare(a.added_at))
  return (
    <section className="flex-1 overflow-y-auto p-6">
      <h2 className="text-xl font-semibold">
        {artist.name}{' '}
        <span className="text-sm font-normal text-zinc-400">
          · {artist.count} songs
        </span>
      </h2>
      <ul className="mt-4 divide-y divide-zinc-800">
        {sorted.map((t) => (
          <li key={t.id} className="flex justify-between py-2 text-sm">
            <div>
              <div>{t.name}</div>
              <div className="text-zinc-500">{t.album.name}</div>
            </div>
            <div className="text-zinc-500">{t.added_at.slice(0, 10)}</div>
          </li>
        ))}
      </ul>
    </section>
  )
}
