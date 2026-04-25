# Spotify Liked Songs → Artist Ranking — Design

- **Date**: 2026-04-25
- **Issue**: [#1](https://github.com/WoojinAhn/spotify-liked-artist-rank/issues/1)
- **Status**: Approved (brainstorming complete, awaiting implementation plan)

## Problem

Spotify lets you sort your Liked Songs by artist alphabetically, but it does not show which artists you have liked the most songs from. There is also no third-party tool that does exactly this — existing "top artists" tools (stats.fm, Musicalyst, Spotify Pie, etc.) all rank by play count, not by liked-songs count. Two listeners can have very different libraries from what they liked vs. what they played.

## Goal

A personal Next.js webapp that:

1. Ranks artists by the number of tracks of theirs in my Liked Songs.
2. Lets me click an artist to see exactly which of their tracks I liked.

## Non-goals

- Time-series insights ("liked over time")
- Genre or album breakdowns
- Mobile-first layout
- Public deployment, multi-user accounts, or Spotify Quota Extension submission
- Any modification of the Spotify library (read-only)

## Scope decisions (from brainstorming)

| Decision | Choice | Rationale |
|---|---|---|
| Audience | Personal-first, extensible | Spotify Dev Mode caps at 25 test users; building for one user removes that constraint while keeping a clean swap point for later. |
| Output | Local Next.js webapp | Two-pane interactive view is the natural fit for "browse a ranking, drill into a row". |
| Features | Ranking + drilldown | Drilldown is the differentiator vs. a CLI dump. |
| Cache | Initial full fetch + diff refresh | 6,045 songs → ~121 paginated calls one-time; subsequent refreshes typically need 1 call because added_at-desc lets us stop at the first cached track. |
| Layout | Two-pane | Left ranking, right detail panel. Comparison and exploration are faster than inline expansion when there are hundreds of artists. |
| Artist counting | Every credited artist | A track with multiple artists increments each. Matches the user intent of "which artists I like songs from", including features. |

## Architecture

### Module layout

```
spotify-liked-artist-rank/
├── app/
│   ├── page.tsx                    # two-pane main view
│   ├── layout.tsx
│   └── api/
│       ├── auth/login/route.ts     # redirect to Spotify authorize
│       ├── auth/callback/route.ts  # exchange code → tokens.json
│       ├── refresh/route.ts        # full or diff fetch → liked.json
│       └── data/route.ts           # serve cached liked.json
├── lib/
│   ├── auth.ts                     # OAuth token read/write/refresh
│   ├── fetcher.ts                  # /me/tracks pagination + diff
│   ├── ranker.ts                   # pure: tracks → artist counts
│   └── storage.ts                  # data/*.json read/write
├── components/
│   ├── ArtistList.tsx              # left pane
│   ├── ArtistDetail.tsx            # right pane
│   └── RefreshButton.tsx
├── data/                           # gitignored
│   ├── tokens.json                 # { access_token, refresh_token, expires_at }
│   └── liked.json                  # cached track list (full library)
├── tests/
│   ├── ranker.test.ts
│   └── fetcher-diff.test.ts
├── .env.local                      # SPOTIFY_CLIENT_ID, _SECRET, _REDIRECT_URI
└── (Next.js, Tailwind, package.json, etc.)
```

### Module responsibilities

**`lib/auth.ts`** — Owns the OAuth lifecycle.
- `getAccessToken()`: returns a valid access token; refreshes via `refresh_token` if expired.
- `saveTokens(tokens)`: writes `data/tokens.json`.
- `loadTokens()`: reads `data/tokens.json`, returns `null` if missing.
- This is the swap point for future expansion: a self-hosted variant replaces this with a per-user token store; a public variant replaces it with sessions and a database. Nothing else in the codebase depends on file storage.

**`lib/fetcher.ts`** — Owns Spotify Web API calls.
- `fetchAllLiked(token)`: pages `/me/tracks?limit=50&offset=N` until exhausted. Returns `Track[]`.
- `fetchSinceDiff(token, lastAddedAt)`: fetches the first page; if all 50 tracks are newer than `lastAddedAt`, fetches the next page; stops when a track at-or-before `lastAddedAt` appears. Returns the new tracks only (deduped by track id as a safety net).
- Handles 429 by reading `Retry-After` and sleeping.

**`lib/ranker.ts`** — Pure. Test target #1.
- `rankArtists(tracks)`: for every track, for every credited artist, increment that artist's count and append the track to its bucket. Returns `Artist[]` sorted by count desc, then by name asc as a stable tiebreaker. Each `Artist` has `{ id, name, count, tracks }`.

**`lib/storage.ts`** — Local JSON read/write for `data/liked.json` and `data/tokens.json`. Wraps `fs.promises`. Creates the `data/` directory on first write.

### Data shape

```ts
type Track = {
  id: string
  name: string
  added_at: string         // ISO timestamp from Spotify
  album: { id: string; name: string }
  artists: { id: string; name: string }[]
}

type Artist = {
  id: string
  name: string
  count: number
  tracks: Track[]          // referenced, not duplicated
}

type Cache = {
  fetched_at: string       // ISO timestamp of last fetch
  tracks: Track[]          // sorted by added_at desc to match Spotify's order
}
```

### Data flow

**First run**

```
User → /api/auth/login
     → Spotify authorize (consent screen)
     → /api/auth/callback?code=…
     → exchange code for tokens
     → save tokens.json
     → redirect to /
/ (page.tsx) detects no liked.json
     → render "Fetch your library" prompt
User clicks Fetch
     → /api/refresh (mode=full)
     → fetcher.fetchAllLiked() with progress events
     → storage.write liked.json
     → return ranking
```

**Subsequent loads**

```
/ (page.tsx) → /api/data → reads liked.json → ranker.rankArtists() → renders two-pane
```

**Refresh click**

```
RefreshButton → /api/refresh (mode=diff)
             → reads cache.tracks[0].added_at
             → fetcher.fetchSinceDiff(token, lastAddedAt)
             → prepend new tracks → write liked.json
             → return updated ranking
```

### UI layout (two-pane)

```
┌──────────────────────────────────────────────────────────────────┐
│  My Liked Artists       6,045 songs · refreshed 2h ago [↻]       │
├──────────────────────┬───────────────────────────────────────────┤
│ Search… ___________  │  Tame Impala · 28 songs                   │
│                      │  ┌─────────────────────────────────────┐  │
│ 1. IU            47  │  │ The Less I Know the Better          │  │
│ 2. Radiohead     32  │  │ Borderline                          │  │
│ 3. Tame Impala   28  │  │ Let It Happen                       │  │
│ ◀ selected ▶         │  │ New Person, Same Old Mistakes       │  │
│ 4. Mac DeMarco   21  │  │ Eventually                          │  │
│ 5. King Krule    18  │  │ …                                   │  │
│ …                    │  └─────────────────────────────────────┘  │
└──────────────────────┴───────────────────────────────────────────┘
```

- Left: virtualized list (artists can run into the hundreds; rendering all rows is wasteful).
- Right: empty state until selection; on click, shows that artist's tracks ordered by `added_at` desc with album name and date.
- Search input filters the left list by artist name (client-side, case-insensitive substring).
- Refresh button is the single mutation in the UI.
- Theme: dark, Spotify-leaning palette, Tailwind defaults plus a few custom accent colors.

## Auth flow detail

- Spotify Developer Dashboard app, redirect URI `http://localhost:3000/api/auth/callback`.
- Authorization Code flow with the client secret stored in `.env.local`.
- Scope: `user-library-read` only.
- Tokens persisted to `data/tokens.json`; `expires_at` recorded so `getAccessToken` can refresh proactively (e.g., at 95% of TTL).
- Refresh failure → respond 401 from API routes, UI redirects to `/api/auth/login`.

## Error handling

| Failure | Behavior |
|---|---|
| Missing `.env.local` values at startup | `/api/auth/login` returns 500 with a setup-instruction page that lists the required keys. |
| Spotify OAuth denies / errors | Callback page renders the error and a "try again" link. |
| 429 rate limit | Fetcher sleeps for `Retry-After` seconds and resumes. Logs the wait. |
| Access token expired | `getAccessToken` refreshes silently. |
| Refresh token revoked | API routes return 401; UI prompts re-login. |
| `liked.json` parse failure | Treat as no cache; trigger a full fetch. |
| Same artist name under two Spotify ids | Counted separately by `id`. Both rows render with the same name; collisions are rare and acceptable for v1. |
| Spotify returns a track with no artists | Skip with a logged warning. |

## Testing scope

- **`ranker.ts`** — unit tests for: empty input, single track multi-artist, tiebreak by name, sort stability, dedup by track id within an artist bucket.
- **`fetcher.ts` diff logic** — unit tests with mocked `fetch`: stops at first overlap, handles full first page of new tracks (cascading to second page), preserves order.
- **`auth.ts`** — light test for refresh-on-expired path.
- Manual checks for everything UI-side. No e2e — personal tool, the cost is not worth it.

## Deliverables / "준비물" checklist

- [ ] Spotify Developer Dashboard app created (5 minutes)
- [ ] `.env.local` populated with `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`
- [ ] Spotify Dev Mode test user added (the user's own account, since the app stays in Dev Mode)
- [ ] Repo scaffolding (Next.js + Tailwind + TS + pnpm)
- [ ] Modules per the layout above
- [ ] Tests for `ranker` and `fetcher`
- [ ] Working two-pane UI

## Future extensibility notes

- **Self-host (B audience)**: replace `lib/auth.ts` with a session-keyed token store (cookies + KV or sqlite). No other module changes.
- **Public (C audience)**: same swap, plus apply for Spotify Quota Extension and add per-user storage. UI stays the same.
- **Time-series**: `liked.json` already has `added_at` — a future page can read the same cache without refetching.
- **Genre breakdown**: would need a second fetcher call to `/artists?ids=…` for genre data; out of scope now.
