'use client'

import { useCallback, useEffect, useState } from 'react'
import type { Artist } from '@/lib/types'
import ArtistList from '@/components/ArtistList'
import ArtistDetail from '@/components/ArtistDetail'
import RefreshButton from '@/components/RefreshButton'

type DataResponse = {
  artists: Artist[]
  total: number
  fetched_at: string | null
}

export default function Page() {
  const [data, setData] = useState<DataResponse | null>(null)
  const [selected, setSelected] = useState<Artist | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/data')
    if (!res.ok) {
      const text = await res.text()
      setError(text || `failed to load (${res.status})`)
      return
    }
    const json = (await res.json()) as DataResponse
    setData(json)
    setError(null)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (error) {
    if (error.includes('Missing SPOTIFY_CLIENT_ID')) {
      return (
        <main className="mx-auto max-w-xl p-6">
          <h1 className="text-lg font-semibold">Setup needed</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Copy <code>.env.example</code> to <code>.env.local</code>, fill in your
            Spotify app credentials, then restart <code>pnpm dev</code>.
          </p>
        </main>
      )
    }
    return <main className="p-6">{error}</main>
  }
  if (!data) return <main className="p-6 text-zinc-400">loading…</main>

  if (data.total === 0) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-950 text-zinc-100">
        <p>No data cached yet.</p>
        <a
          href="/api/auth/login"
          className="rounded bg-emerald-600 px-4 py-2 hover:bg-emerald-500"
        >
          1. Log in with Spotify
        </a>
        <RefreshButton mode="full" onDone={load}>
          2. Fetch my Liked Songs
        </RefreshButton>
      </main>
    )
  }

  return (
    <main className="flex h-screen flex-col bg-zinc-950 text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-800 px-6 py-3">
        <h1 className="text-lg font-semibold">My Liked Artists</h1>
        <div className="flex items-center gap-4 text-sm text-zinc-400">
          <span>
            {data.total.toLocaleString()} songs
            {data.fetched_at && ` · refreshed ${timeAgo(data.fetched_at)}`}
          </span>
          <RefreshButton mode="diff" onDone={load}>
            Refresh
          </RefreshButton>
        </div>
      </header>
      <div className="flex flex-1 overflow-hidden">
        <ArtistList
          artists={data.artists}
          selected={selected}
          onSelect={setSelected}
        />
        <ArtistDetail artist={selected} />
      </div>
    </main>
  )
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}
