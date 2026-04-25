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
