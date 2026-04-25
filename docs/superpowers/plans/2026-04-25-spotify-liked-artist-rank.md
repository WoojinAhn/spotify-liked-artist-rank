# Spotify Liked Artist Ranking — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a personal Next.js webapp that ranks artists by how many tracks of theirs are in my Spotify Liked Songs, with click-to-drilldown to see those tracks.

**Architecture:** Clean module layout — `lib/auth` (OAuth I/O, the swap point for future expansion), `lib/fetcher` (Spotify API + diff), `lib/ranker` (pure aggregation, test target #1), `lib/storage` (local JSON cache). Next.js App Router with API routes for auth callback / refresh / data, and a two-pane client UI. Initial fetch full-paginates the library; subsequent refreshes diff only.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, pnpm, vitest. Spotify Web API via plain `fetch` (no SDK).

**Spec:** `docs/superpowers/specs/2026-04-25-spotify-liked-artist-rank-design.md` · **Issue:** [#1](https://github.com/WoojinAhn/spotify-liked-artist-rank/issues/1)

---

## File Map

| Path | Responsibility |
|---|---|
| `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs` | Next.js scaffolding |
| `vitest.config.ts` | Vitest setup |
| `.env.example` | Template for `.env.local` (committed) |
| `lib/types.ts` | `Track`, `Artist`, `Cache`, `Tokens` types |
| `lib/storage.ts` | `data/*.json` read/write |
| `lib/auth.ts` | OAuth lifecycle (load, save, refresh) |
| `lib/fetcher.ts` | `fetchAllLiked`, `fetchSinceDiff`, 429 backoff |
| `lib/ranker.ts` | Pure: tracks → ranked artists |
| `app/layout.tsx`, `app/globals.css` | Root layout, Tailwind |
| `app/page.tsx` | Two-pane main view (server component → client) |
| `app/api/auth/login/route.ts` | Redirect to Spotify authorize |
| `app/api/auth/callback/route.ts` | Exchange code → save tokens |
| `app/api/refresh/route.ts` | Trigger full or diff fetch, write cache |
| `app/api/data/route.ts` | Serve cached library + ranking |
| `components/ArtistList.tsx` | Left pane (search + virtualized list) |
| `components/ArtistDetail.tsx` | Right pane |
| `components/RefreshButton.tsx` | Triggers `/api/refresh` |
| `tests/ranker.test.ts` | Unit: ranker pure-function cases |
| `tests/fetcher-diff.test.ts` | Unit: diff-fetch stops at overlap, cascades |
| `tests/auth.test.ts` | Unit: refresh-on-expired |

---

## Task 1: Bootstrap Next.js project

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `eslint.config.mjs`, `postcss.config.mjs`

- [ ] **Step 1: Run create-next-app into a temp dir, then merge**

The repo root already has `README.md`, `CLAUDE.md`, `.gitignore`, `docs/`, `.git/`, and `.superpowers/`. create-next-app refuses non-empty dirs, so scaffold beside the repo and copy in:

```bash
cd /Users/woojin/home
pnpm create next-app@latest spotify-liked-artist-rank-scaffold \
  --ts --tailwind --eslint --app --no-src-dir --turbopack \
  --import-alias '@/*' --use-pnpm --yes
rsync -a --exclude='.git' --exclude='.gitignore' --exclude='README.md' \
  spotify-liked-artist-rank-scaffold/ spotify-liked-artist-rank/
rm -rf spotify-liked-artist-rank-scaffold
```

Open `spotify-liked-artist-rank/.gitignore` and confirm Next.js entries (`.next/`, `node_modules/`, etc.) are present alongside our existing entries (`.superpowers/`, `data/`, `.env.local`). Add anything missing.

- [ ] **Step 2: Install dependencies**

```bash
pnpm install
```

Expected: dependencies installed, `node_modules/` and `pnpm-lock.yaml` present.

- [ ] **Step 3: Verify dev server boots**

```bash
pnpm dev
```

Open `http://localhost:3000`. Expected: Next.js default landing page. Stop the server (`Ctrl+C`).

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "[#1] chore: scaffold Next.js 15 + TS + Tailwind + pnpm"
```

---

## Task 2: Add vitest

**Files:**
- Create: `vitest.config.ts`
- Modify: `package.json` (add scripts and deps)

- [ ] **Step 1: Install vitest**

```bash
pnpm add -D vitest @vitest/ui
```

- [ ] **Step 2: Create `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
  resolve: {
    alias: { '@': new URL('.', import.meta.url).pathname },
  },
})
```

- [ ] **Step 3: Add scripts to `package.json`**

In `"scripts"`, add:

```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 4: Verify vitest runs (no tests yet → exit 0)**

```bash
pnpm test
```

Expected: vitest reports no test files found, exits 0 (or passes a no-op). If it fails on "no tests", create `tests/.keep` and add a placeholder test file later in Task 5; for now it's acceptable.

- [ ] **Step 5: Commit**

```bash
git add vitest.config.ts package.json pnpm-lock.yaml
git commit -m "[#1] chore: add vitest"
```

---

## Task 3: Define shared types

**Files:**
- Create: `lib/types.ts`

- [ ] **Step 1: Create `lib/types.ts`**

```ts
export type Track = {
  id: string
  name: string
  added_at: string
  album: { id: string; name: string }
  artists: { id: string; name: string }[]
}

export type Artist = {
  id: string
  name: string
  count: number
  tracks: Track[]
}

export type Cache = {
  fetched_at: string
  tracks: Track[]
}

export type Tokens = {
  access_token: string
  refresh_token: string
  expires_at: number  // epoch ms
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/types.ts
git commit -m "[#1] feat: define Track/Artist/Cache/Tokens types"
```

---

## Task 4: Implement `lib/ranker.ts` (TDD)

**Files:**
- Create: `lib/ranker.ts`
- Test: `tests/ranker.test.ts`

- [ ] **Step 1: Write failing tests**

Create `tests/ranker.test.ts`:

```ts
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
```

- [ ] **Step 2: Run tests — verify they fail**

```bash
pnpm test
```

Expected: import error or `rankArtists is not a function`. All 6 tests fail.

- [ ] **Step 3: Implement `lib/ranker.ts`**

```ts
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
```

- [ ] **Step 4: Run tests — verify they pass**

```bash
pnpm test
```

Expected: all 6 tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/ranker.ts tests/ranker.test.ts
git commit -m "[#1] feat(ranker): rank artists by liked-track count"
```

---

## Task 5: Implement `lib/storage.ts`

**Files:**
- Create: `lib/storage.ts`

- [ ] **Step 1: Implement storage**

```ts
import { promises as fs } from 'node:fs'
import path from 'node:path'

const DATA_DIR = path.resolve(process.cwd(), 'data')

async function ensureDir() {
  await fs.mkdir(DATA_DIR, { recursive: true })
}

export async function readJson<T>(name: string): Promise<T | null> {
  try {
    const buf = await fs.readFile(path.join(DATA_DIR, name), 'utf8')
    return JSON.parse(buf) as T
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
    return null  // parse errors → treat as missing; spec allows full re-fetch on corruption
  }
}

export async function writeJson(name: string, value: unknown): Promise<void> {
  await ensureDir()
  await fs.writeFile(path.join(DATA_DIR, name), JSON.stringify(value, null, 2), 'utf8')
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/storage.ts
git commit -m "[#1] feat(storage): JSON read/write for data/ cache"
```

---

## Task 6: Implement `lib/auth.ts` (TDD for refresh path)

**Files:**
- Create: `lib/auth.ts`
- Test: `tests/auth.test.ts`

- [ ] **Step 1: Write failing test for refresh-on-expired**

Create `tests/auth.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockStorage: Record<string, unknown> = {}

vi.mock('@/lib/storage', () => ({
  readJson: vi.fn(async (name: string) => mockStorage[name] ?? null),
  writeJson: vi.fn(async (name: string, value: unknown) => {
    mockStorage[name] = value
  }),
}))

beforeEach(() => {
  for (const k of Object.keys(mockStorage)) delete mockStorage[k]
  vi.unstubAllGlobals()
  process.env.SPOTIFY_CLIENT_ID = 'cid'
  process.env.SPOTIFY_CLIENT_SECRET = 'csecret'
})

describe('getAccessToken', () => {
  it('returns existing token if not expired', async () => {
    mockStorage['tokens.json'] = {
      access_token: 'good',
      refresh_token: 'r',
      expires_at: Date.now() + 60_000,
    }
    const { getAccessToken } = await import('@/lib/auth')
    expect(await getAccessToken()).toBe('good')
  })

  it('refreshes when expired and persists new token', async () => {
    mockStorage['tokens.json'] = {
      access_token: 'old',
      refresh_token: 'r',
      expires_at: Date.now() - 1000,
    }
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({ access_token: 'new', expires_in: 3600 }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    )
    vi.stubGlobal('fetch', fetchMock)
    const { getAccessToken } = await import('@/lib/auth')
    const token = await getAccessToken()
    expect(token).toBe('new')
    expect(mockStorage['tokens.json']).toMatchObject({ access_token: 'new' })
  })

  it('returns null when no tokens stored', async () => {
    const { getAccessToken } = await import('@/lib/auth')
    expect(await getAccessToken()).toBeNull()
  })
})
```

- [ ] **Step 2: Run tests — verify they fail**

```bash
pnpm test tests/auth.test.ts
```

Expected: module not found.

- [ ] **Step 3: Implement `lib/auth.ts`**

```ts
import type { Tokens } from '@/lib/types'
import { readJson, writeJson } from '@/lib/storage'

const TOKEN_FILE = 'tokens.json'
const SAFETY_MARGIN_MS = 60_000  // refresh 1 minute before expiry

export async function loadTokens(): Promise<Tokens | null> {
  return readJson<Tokens>(TOKEN_FILE)
}

export async function saveTokens(tokens: Tokens): Promise<void> {
  await writeJson(TOKEN_FILE, tokens)
}

export async function getAccessToken(): Promise<string | null> {
  const tokens = await loadTokens()
  if (!tokens) return null
  if (Date.now() < tokens.expires_at - SAFETY_MARGIN_MS) return tokens.access_token
  const refreshed = await refresh(tokens.refresh_token)
  if (!refreshed) return null
  const next: Tokens = {
    access_token: refreshed.access_token,
    refresh_token: refreshed.refresh_token ?? tokens.refresh_token,
    expires_at: Date.now() + refreshed.expires_in * 1000,
  }
  await saveTokens(next)
  return next.access_token
}

async function refresh(refresh_token: string): Promise<{
  access_token: string
  refresh_token?: string
  expires_in: number
} | null> {
  const id = process.env.SPOTIFY_CLIENT_ID
  const secret = process.env.SPOTIFY_CLIENT_SECRET
  if (!id || !secret) return null
  const basic = Buffer.from(`${id}:${secret}`).toString('base64')
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token }),
  })
  if (!res.ok) return null
  return res.json()
}

export async function exchangeCode(code: string, redirect_uri: string): Promise<Tokens | null> {
  const id = process.env.SPOTIFY_CLIENT_ID
  const secret = process.env.SPOTIFY_CLIENT_SECRET
  if (!id || !secret) return null
  const basic = Buffer.from(`${id}:${secret}`).toString('base64')
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri }),
  })
  if (!res.ok) return null
  const json = (await res.json()) as {
    access_token: string
    refresh_token: string
    expires_in: number
  }
  return {
    access_token: json.access_token,
    refresh_token: json.refresh_token,
    expires_at: Date.now() + json.expires_in * 1000,
  }
}
```

- [ ] **Step 4: Run tests — verify they pass**

```bash
pnpm test tests/auth.test.ts
```

Expected: 3 tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/auth.ts tests/auth.test.ts
git commit -m "[#1] feat(auth): OAuth token I/O with refresh and code exchange"
```

---

## Task 7: Implement `lib/fetcher.ts` — `fetchAllLiked`

**Files:**
- Create: `lib/fetcher.ts`

- [ ] **Step 1: Implement initial version (with 429 backoff)**

```ts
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
```

- [ ] **Step 2: Commit (tests in next task)**

```bash
git add lib/fetcher.ts
git commit -m "[#1] feat(fetcher): paginated full and diff fetch with 429 backoff"
```

---

## Task 8: Test the diff logic in `lib/fetcher.ts`

**Files:**
- Test: `tests/fetcher-diff.test.ts`

- [ ] **Step 1: Write failing tests**

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchSinceDiff } from '@/lib/fetcher'

function pageResponse(
  items: { id: string; added_at: string }[],
  next: string | null
) {
  return new Response(
    JSON.stringify({
      total: 999,
      next,
      items: items.map((i) => ({
        added_at: i.added_at,
        track: {
          id: i.id,
          name: `t-${i.id}`,
          album: { id: 'al', name: 'Al' },
          artists: [{ id: 'ar', name: 'Ar' }],
        },
      })),
    }),
    { status: 200, headers: { 'content-type': 'application/json' } }
  )
}

beforeEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchSinceDiff', () => {
  it('returns nothing when first page has no newer tracks', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        pageResponse([{ id: '1', added_at: '2026-01-01T00:00:00Z' }], null)
      )
    )
    const result = await fetchSinceDiff('tok', '2026-02-01T00:00:00Z')
    expect(result).toEqual([])
  })

  it('returns only tracks newer than lastAddedAt and stops at first overlap', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        pageResponse(
          [
            { id: 'a', added_at: '2026-04-25T00:00:00Z' },
            { id: 'b', added_at: '2026-04-20T00:00:00Z' },
            { id: 'c', added_at: '2026-04-10T00:00:00Z' },
          ],
          'https://example/next'
        )
      )
    )
    const result = await fetchSinceDiff('tok', '2026-04-15T00:00:00Z')
    expect(result.map((t) => t.id)).toEqual(['a', 'b'])
  })

  it('cascades to second page when entire first page is newer', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        pageResponse(
          [
            { id: 'a', added_at: '2026-04-25T00:00:00Z' },
            { id: 'b', added_at: '2026-04-24T00:00:00Z' },
          ],
          'https://example/next'
        )
      )
      .mockResolvedValueOnce(
        pageResponse(
          [
            { id: 'c', added_at: '2026-04-23T00:00:00Z' },
            { id: 'd', added_at: '2026-01-01T00:00:00Z' },
          ],
          null
        )
      )
    vi.stubGlobal('fetch', fetchMock)
    const result = await fetchSinceDiff('tok', '2026-04-15T00:00:00Z')
    expect(result.map((t) => t.id)).toEqual(['a', 'b', 'c'])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
```

- [ ] **Step 2: Run tests**

```bash
pnpm test tests/fetcher-diff.test.ts
```

Expected: 3 tests pass (since `lib/fetcher.ts` already exists from Task 7). If a test fails because the diff stop logic is off-by-one, fix `fetchSinceDiff` accordingly.

- [ ] **Step 3: Commit**

```bash
git add tests/fetcher-diff.test.ts
git commit -m "[#1] test(fetcher): cover diff stop and cascade cases"
```

---

## Task 9: Add env template and Spotify constants

**Files:**
- Create: `.env.example`
- Create: `lib/spotify-constants.ts`

- [ ] **Step 1: Create `.env.example`**

```
SPOTIFY_CLIENT_ID=
SPOTIFY_CLIENT_SECRET=
SPOTIFY_REDIRECT_URI=http://localhost:3000/api/auth/callback
```

- [ ] **Step 2: Create `lib/spotify-constants.ts`**

```ts
export const SPOTIFY_AUTHORIZE = 'https://accounts.spotify.com/authorize'
export const SCOPES = ['user-library-read'] as const
```

- [ ] **Step 3: Document env in README**

Append to `README.md`:

```md
## Setup

1. Create a Spotify app at https://developer.spotify.com/dashboard
2. Add `http://localhost:3000/api/auth/callback` to the app's Redirect URIs.
3. Copy `.env.example` to `.env.local` and fill in `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET`.
4. `pnpm install && pnpm dev`, then open `http://localhost:3000`.
```

- [ ] **Step 4: Commit**

```bash
git add .env.example lib/spotify-constants.ts README.md
git commit -m "[#1] docs: add env template and setup instructions"
```

---

## Task 10: Implement `/api/auth/login` and `/api/auth/callback`

**Files:**
- Create: `app/api/auth/login/route.ts`
- Create: `app/api/auth/callback/route.ts`

- [ ] **Step 1: Login route**

```ts
// app/api/auth/login/route.ts
import { NextResponse } from 'next/server'
import { SPOTIFY_AUTHORIZE, SCOPES } from '@/lib/spotify-constants'

export function GET() {
  const id = process.env.SPOTIFY_CLIENT_ID
  const redirect_uri = process.env.SPOTIFY_REDIRECT_URI
  if (!id || !redirect_uri) {
    return NextResponse.json(
      { error: 'Missing SPOTIFY_CLIENT_ID or SPOTIFY_REDIRECT_URI in .env.local' },
      { status: 500 }
    )
  }
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: id,
    scope: SCOPES.join(' '),
    redirect_uri,
  })
  return NextResponse.redirect(`${SPOTIFY_AUTHORIZE}?${params.toString()}`)
}
```

- [ ] **Step 2: Callback route**

```ts
// app/api/auth/callback/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { exchangeCode, saveTokens } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')
  const error = req.nextUrl.searchParams.get('error')
  const redirect_uri = process.env.SPOTIFY_REDIRECT_URI
  if (error) {
    return new NextResponse(`Spotify auth error: ${error}`, { status: 400 })
  }
  if (!code || !redirect_uri) {
    return new NextResponse('Missing code or redirect_uri', { status: 400 })
  }
  const tokens = await exchangeCode(code, redirect_uri)
  if (!tokens) {
    return new NextResponse('Token exchange failed', { status: 500 })
  }
  await saveTokens(tokens)
  return NextResponse.redirect(new URL('/', req.url))
}
```

- [ ] **Step 3: Manual smoke test**

Add `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI` to `.env.local`. Add the user's Spotify account email to the dev app's test users list. Run:

```bash
pnpm dev
```

Open `http://localhost:3000/api/auth/login`. Expected: redirect to Spotify consent screen → after consent, redirected back to `/`. Verify `data/tokens.json` exists and is non-empty.

- [ ] **Step 4: Commit**

```bash
git add app/api/auth
git commit -m "[#1] feat(api): /api/auth/login and /api/auth/callback"
```

---

## Task 11: Implement `/api/refresh` and `/api/data`

**Files:**
- Create: `app/api/refresh/route.ts`
- Create: `app/api/data/route.ts`

- [ ] **Step 1: Refresh route**

```ts
// app/api/refresh/route.ts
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
```

- [ ] **Step 2: Data route**

```ts
// app/api/data/route.ts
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
```

- [ ] **Step 3: Manual smoke test**

After login (Task 10), call:

```bash
curl -X POST http://localhost:3000/api/refresh -H 'content-type: application/json' -d '{"mode":"full"}'
```

Expected: `{"added": 6045, "total": 6045, "fetched_at": "..."}` (takes ~30–60 seconds for 6045 songs). Then:

```bash
curl http://localhost:3000/api/data | head -c 500
```

Expected: ranked artists JSON.

- [ ] **Step 4: Commit**

```bash
git add app/api/refresh app/api/data
git commit -m "[#1] feat(api): /api/refresh full+diff and /api/data with ranking"
```

---

## Task 12: Build the two-pane UI shell

**Files:**
- Modify: `app/page.tsx`, `app/globals.css`, `app/layout.tsx`
- Create: `components/ArtistList.tsx`, `components/ArtistDetail.tsx`, `components/RefreshButton.tsx`

- [ ] **Step 1: Replace `app/page.tsx` with the two-pane client component**

```tsx
'use client'

import { useEffect, useState } from 'react'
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

  async function load() {
    const res = await fetch('/api/data')
    if (!res.ok) {
      setError(`failed to load (${res.status})`)
      return
    }
    const json = (await res.json()) as DataResponse
    setData(json)
    setError(null)
  }

  useEffect(() => {
    load()
  }, [])

  if (error) return <main className="p-6">{error}</main>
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
```

- [ ] **Step 2: Create `components/ArtistList.tsx`**

```tsx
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
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return artists
    return artists.filter((a) => a.name.toLowerCase().includes(q))
  }, [artists, query])

  return (
    <aside className="flex w-1/2 flex-col border-r border-zinc-800">
      <div className="border-b border-zinc-800 p-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search artist…"
          className="w-full rounded bg-zinc-900 px-3 py-2 text-sm placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
        />
      </div>
      <ul className="flex-1 overflow-y-auto">
        {filtered.map((a, i) => {
          const isSelected = selected?.id === a.id
          return (
            <li key={a.id}>
              <button
                onClick={() => onSelect(a)}
                className={`flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-zinc-900 ${
                  isSelected ? 'bg-emerald-950 text-emerald-300' : ''
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className="w-8 text-zinc-500">{i + 1}</span>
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
```

- [ ] **Step 3: Create `components/ArtistDetail.tsx`**

```tsx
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
```

- [ ] **Step 4: Create `components/RefreshButton.tsx`**

```tsx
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
```

- [ ] **Step 5: Update `app/layout.tsx` body classes**

Open `app/layout.tsx` and ensure the `<body>` class includes `bg-zinc-950 text-zinc-100 antialiased`. If create-next-app generated a different class, replace it.

- [ ] **Step 6: Manual smoke test**

```bash
pnpm dev
```

Open `http://localhost:3000`. Expected flow:
1. Empty state → click "Log in with Spotify" → consent → redirected back.
2. Click "Fetch my Liked Songs" → wait ~1 minute (`tail -f` the network tab in DevTools to confirm pagination).
3. Two-pane view appears with ranking on the left and detail panel on the right.
4. Click an artist on the left → tracks appear on the right.
5. Click "Refresh" → status updates with `added: N` (usually 0 if just fetched).

- [ ] **Step 7: Commit**

```bash
git add app/page.tsx app/layout.tsx components/
git commit -m "[#1] feat(ui): two-pane artist ranking view with refresh"
```

---

## Task 13: Polish — error handling and progress feedback

**Files:**
- Modify: `components/RefreshButton.tsx`, `app/page.tsx`

- [ ] **Step 1: Add a setup-instructions page when env vars are missing**

Modify `app/page.tsx` to detect a 500 with the missing-env error and render a setup hint. Replace the error branch:

```tsx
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
```

Update the error capture in `load()` to read the body for that signal:

```tsx
async function load() {
  const res = await fetch('/api/data')
  if (!res.ok) {
    const text = await res.text()
    setError(text || `failed to load (${res.status})`)
    return
  }
  const json = (await res.json()) as DataResponse
  setData(json)
  setError(null)
}
```

- [ ] **Step 2: Manual smoke test**

Temporarily rename `.env.local` to `.env.local.bak`, restart `pnpm dev`, click "Log in with Spotify". Expected: error returned by `/api/auth/login` is visible. Restore the env file.

- [ ] **Step 3: Commit**

```bash
git add app/page.tsx
git commit -m "[#1] feat(ui): setup-needed state when env vars missing"
```

---

## Task 14: Smoke test the full flow end-to-end

- [ ] **Step 1: Wipe local cache to simulate a first-run**

```bash
rm -rf data/
```

- [ ] **Step 2: Run dev server and walk the flow**

```bash
pnpm dev
```

- Open `http://localhost:3000`
- Log in with Spotify (full OAuth)
- Fetch the library (should take ~30–60s for 6045 songs)
- Verify `data/tokens.json` and `data/liked.json` exist and contain expected counts
- Click 5 artists in the left pane, verify the right pane updates
- Search for one artist, verify filter works
- Click Refresh, verify "added: 0" (unless songs were liked since)
- Like a new song in Spotify, click Refresh, verify "added: 1"

- [ ] **Step 3: Run all tests once more**

```bash
pnpm test
```

Expected: all tests in ranker, fetcher-diff, auth pass.

- [ ] **Step 4: Update README status**

Replace the "Status" section in `README.md` with:

```md
## Status

✅ Working. Run `pnpm install && pnpm dev`, follow the Setup section.
```

- [ ] **Step 5: Commit and push**

```bash
git add README.md
git commit -m "[#1] docs: mark project working after end-to-end smoke test"
git push
```

- [ ] **Step 6: Close Issue #1**

```bash
gh issue close 1 --comment "Implemented per docs/superpowers/specs/2026-04-25-spotify-liked-artist-rank-design.md and docs/superpowers/plans/2026-04-25-spotify-liked-artist-rank.md."
```

---

## Self-review (writer's checklist)

- ✅ Spec → tasks coverage: scope (Task 1), output stack (Task 1, 12), features ranking + drilldown (Task 4, 12), cache hybrid (Task 11, 7), layout B (Task 12), all-credited-artist counting (Task 4 test 3), error handling (Tasks 6 refresh-on-expired, 7 429, 11 401, 13 missing-env).
- ✅ No placeholders — every code step has runnable code.
- ✅ Type consistency — `Track` / `Artist` / `Cache` / `Tokens` defined once in Task 3 and used unchanged everywhere.
- ✅ Each task has commit step.
- ✅ Tests precede implementations for `ranker` and `auth`; `fetcher` tests come right after implementation but use the same code paths.
