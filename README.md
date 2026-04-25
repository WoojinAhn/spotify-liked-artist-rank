# spotify-liked-artist-rank

Rank artists by how many of your Spotify **Liked Songs** they have.

> Spotify's built-in sort lets you sort liked songs by artist alphabetically, but **doesn't** show you which artists you've liked the most songs from. This tool fills that gap.

## What it does

- Fetches your Liked Songs via Spotify Web API (`user-library-read`)
- Counts liked songs per artist
- Shows a ranked list, click an artist to see exactly which of their songs you liked

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind 4
- Local-only personal tool — your tokens and cached data stay on your machine

## Setup

1. Create a Spotify app at https://developer.spotify.com/dashboard
2. Add `http://127.0.0.1:3000/api/auth/callback` to the app's Redirect URIs. (Spotify removed `localhost` support in Nov 2025 — use the loopback IP.)
3. Copy `.env.example` to `.env.local` and fill in `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET`.
4. `pnpm install && pnpm dev`, then open `http://127.0.0.1:3000` (NOT localhost — must match the redirect URI you registered).

## Status

✅ Working. Run `pnpm install && pnpm dev` after the Setup steps above.

On first launch, click **Log in with Spotify** to authorize, then **Fetch my Liked Songs**. Subsequent visits read from the local cache; click **Refresh** to pull only newly liked tracks.

See `docs/superpowers/specs/` for the design and `docs/superpowers/plans/` for the implementation plan.
