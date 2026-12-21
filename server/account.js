import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

export const key =
  process.env.MONID_API_KEY?.trim() ||
  (process.env.IFM_MONID_ENV
    ? parseEnv(readFileSync(process.env.IFM_MONID_ENV, 'utf8')).MONID_API_KEY?.trim()
    : '')
