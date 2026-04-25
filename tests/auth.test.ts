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
