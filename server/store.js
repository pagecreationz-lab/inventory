import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { fail, freshState } from './model.js'

const { SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY } = process.env
const secret = SUPABASE_SECRET_KEY || SUPABASE_SERVICE_ROLE_KEY
if (Boolean(SUPABASE_URL) !== Boolean(secret)) throw new Error('Set both SUPABASE_URL and a Supabase server key.')
if (process.env.VERCEL === '1' && !SUPABASE_URL) throw new Error('Set the Supabase environment variables in Vercel to run the hosted workspace.')
if (!SUPABASE_URL && process.env.NODE_ENV === 'production' && process.env.DEMO_MODE !== 'true') throw new Error('Production requires Supabase or explicit DEMO_MODE=true.')
export const supabase = SUPABASE_URL ? createClient(SUPABASE_URL, secret, { auth: { autoRefreshToken: false, persistSession: false } }) : null

const folder = resolve(process.env.DATA_DIR || 'data')
const path = resolve(folder, 'revampfy.json')
const legacyPath = resolve(folder, 'stockroom.json')
let localQueue = Promise.resolve()

export async function readState() {
  if (supabase) {
    const { data, error } = await supabase.from('inventory_workspace').select('state,version').eq('id', 1).single()
    if (error) throw error
    return { state: { ...freshState(), ...data.state }, version: data.version }
  }
  try {
    return { state: JSON.parse(await readFile(path, 'utf8')) }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  try {
    return { state: JSON.parse(await readFile(legacyPath, 'utf8')) }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  return { state: freshState() }
}

export async function mutate(operation, initialSnapshot) {
  if (supabase) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const { state, version } = attempt === 0 && initialSnapshot ? initialSnapshot : await readState()
      const result = operation(state)
      const { data, error } = await supabase.from('inventory_workspace')
        .update({ state, version: version + 1 }).eq('id', 1).eq('version', version).select('id').maybeSingle()
      if (error) throw error
      if (data) return result
    }
    fail('The workspace is busy. Please try again.', 409)
  }
  const next = localQueue.then(async () => {
    const { state } = await readState()
    const result = operation(state)
    await mkdir(folder, { recursive: true })
    await writeFile(path + '.tmp', JSON.stringify(state, null, 2))
    await rename(path + '.tmp', path)
    return result
  })
  localQueue = next.catch(() => {})
  return next
}
