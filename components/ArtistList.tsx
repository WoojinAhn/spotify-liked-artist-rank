'use client'

import { useMemo, useState } from 'react'
import type { Artist } from '@/lib/types'

type Props = {
  artists: Artist[]
  selected: Artist | null
  onSelect: (a: Artist) => void
}

export default function ArtistList({ artists, selected, onSelect }: Props) {
  const [query, setQuery] = useState('')

  const rankById = useMemo(() => {
    const m = new Map<string, number>()
    artists.forEach((a, idx) => m.set(a.id, idx + 1))
    return m
  }, [artists])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return artists
    return artists.filter((a) => a.name.toLowerCase().includes(q))
  }, [artists, query])

  return (
    <aside className="flex w-1/2 flex-col border-r border-zinc-800">
      <div className="border-b border-zinc-800 p-3">
        <input
          aria-label="Search artists"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search artist…"
          className="w-full rounded bg-zinc-900 px-3 py-2 text-sm placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
        />
      </div>
      <ul className="flex-1 overflow-y-auto">
        {filtered.map((a) => {
          const isSelected = selected?.id === a.id
          return (
            <li key={a.id}>
              <button
                onClick={() => onSelect(a)}
                aria-current={isSelected ? 'true' : undefined}
                className={`flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-zinc-900 ${
                  isSelected ? 'bg-emerald-950 text-emerald-300' : ''
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className="w-8 text-zinc-500">{rankById.get(a.id)}</span>
                  <span>{a.name}</span>
                </span>
                <span className="text-emerald-500">{a.count}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </aside>
  )
}
