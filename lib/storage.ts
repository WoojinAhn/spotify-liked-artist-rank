import { promises as fs } from 'node:fs'
import path from 'node:path'

const DATA_DIR = path.resolve(process.cwd(), 'data')

async function ensureDir() {
  await fs.mkdir(DATA_DIR, { recursive: true })
}

export async function readJson<T>(name: string): Promise<T | null> {
  try {
    const buf = await fs.readFile(path.join(DATA_DIR, name), 'utf8')
    return JSON.parse(buf) as T
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
    return null  // parse errors → treat as missing; spec allows full re-fetch on corruption
  }
}

export async function writeJson(name: string, value: unknown): Promise<void> {
  await ensureDir()
  await fs.writeFile(path.join(DATA_DIR, name), JSON.stringify(value, null, 2), 'utf8')
}
