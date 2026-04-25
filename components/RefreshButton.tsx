'use client'

import { useState } from 'react'

type Props = {
  mode: 'full' | 'diff'
  onDone: () => void
  children: React.ReactNode
}

export default function RefreshButton({ mode, onDone, children }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function go() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/refresh', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode }),
      })
      if (!res.ok) {
        if (res.status === 401) {
          window.location.href = '/api/auth/login'
          return
        }
        const text = await res.text()
        setError(`refresh failed (${res.status}): ${text.slice(0, 120)}`)
        return
      }
      onDone()
    } catch (e) {
      setError(`refresh failed: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="inline-flex flex-col items-end">
      <button
        onClick={go}
        disabled={busy}
        className="rounded bg-emerald-600 px-3 py-1 text-sm hover:bg-emerald-500 disabled:opacity-50"
      >
        {busy ? 'refreshing…' : children}
      </button>
      {error && <span className="mt-1 text-xs text-red-400">{error}</span>}
    </span>
  )
}
