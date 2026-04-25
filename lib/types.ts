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
