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
