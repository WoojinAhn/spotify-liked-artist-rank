# spotify-liked-artist-rank

Rank artists by how many of your Spotify **Liked Songs** they have.

> Spotify's built-in sort lets you sort liked songs by artist alphabetically, but **doesn't** show you which artists you've liked the most songs from. This tool fills that gap.

## What it does

- Fetches your Liked Songs via Spotify Web API (`user-library-read`)
- Counts liked songs per artist
- Shows a ranked list, click an artist to see exactly which of their songs you liked

## Stack

- Next.js 15 (App Router) + TypeScript + Tailwind
- Local-only personal tool — your tokens and cached data stay on your machine

## Status

🚧 In design. See `docs/superpowers/specs/` for the design doc.
