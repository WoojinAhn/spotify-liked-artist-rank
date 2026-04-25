import type { Tokens } from '@/lib/types'
import { readJson, writeJson } from '@/lib/storage'

const TOKEN_FILE = 'tokens.json'
const SAFETY_MARGIN_MS = 30_000  // refresh 30s before expiry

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
  const json = (await res.json()) as Partial<{
    access_token: string
    refresh_token: string
    expires_in: number
  }>
  if (typeof json.access_token !== 'string' || typeof json.expires_in !== 'number') return null
  return {
    access_token: json.access_token,
    refresh_token: json.refresh_token,
    expires_in: json.expires_in,
  }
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
  const json = (await res.json()) as Partial<{
    access_token: string
    refresh_token: string
    expires_in: number
  }>
  if (
    typeof json.access_token !== 'string' ||
    typeof json.refresh_token !== 'string' ||
    typeof json.expires_in !== 'number'
  ) {
    return null
  }
  return {
    access_token: json.access_token,
    refresh_token: json.refresh_token,
    expires_at: Date.now() + json.expires_in * 1000,
  }
}
