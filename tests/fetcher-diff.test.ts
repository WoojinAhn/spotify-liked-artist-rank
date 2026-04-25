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
