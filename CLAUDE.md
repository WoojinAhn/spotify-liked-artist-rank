# CLAUDE.md

This file provides guidance to Claude Code when working with this repository.

## Overview

Personal Next.js webapp that fetches your Spotify Liked Songs and ranks artists by how many of their songs you've liked. Local-only by default (Spotify Dev Mode), with a module layout that makes self-hosting or public OSS deployment a small change rather than a rewrite.

## Architecture (target)

- `app/` — Next.js App Router pages and API routes
- `lib/auth.ts` — OAuth token acquisition / refresh / storage. **Swap point** for personal → self-host → public.
- `lib/fetcher.ts` — `/me/tracks` pagination and diff-fetch
- `lib/ranker.ts` — pure function: track list → artist counts (test target #1)
- `lib/storage.ts` — local JSON cache I/O
- `data/` — gitignored. Holds `tokens.json` and `liked.json`.

## Workflow conventions

- Issue-first: open a GitHub issue before any code change.
- Solo work: `feature/*` → `master` direct merge is fine, no PR required.
- Commit format: `[ISSUE-N] type: description` where type ∈ {feat, fix, docs, chore, refactor, test}.

## Tech stack

- Next.js 15 (App Router), React 19, TypeScript
- Tailwind CSS 4
- pnpm
- Spotify Web API via plain `fetch` (no SDK wrapper, fewer deps)
- vitest for unit tests on `ranker.ts` and `fetcher.ts` diff logic

## Out of scope (for now)

- Time-series / "liked over time" insights
- Genre breakdown
- Public deployment / Spotify Quota Extension submission
- Mobile-first layout (desktop two-pane is the primary view)

## Spec

Design doc lives in `docs/superpowers/specs/` (created during brainstorming).
