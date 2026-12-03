import { randomBytes, scrypt as deriveKey, timingSafeEqual } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { fail } from './model.js'

const scrypt = promisify(deriveKey)
const loginWindow = 10 * 60 * 1000
const lifetime = 8 * 60 * 60 * 1000
const sessions = new Map()
const attempts = new Map()
let accountQueue = Promise.resolve()

export const workspaceRoles = ['Super admin', 'Manager']
export const accountFile = () => resolve(process.env.DATA_DIR || 'data', 'local-users.json')

export async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: (await scrypt(password, salt, 64)).toString('hex') }
}

export async function localAccounts() {
  try { return JSON.parse(await readFile(accountFile(), 'utf8')) }
  catch (error) {
    if (error.code !== 'ENOENT') throw error
    return []
  }
}

export async function writeLocalAccounts(accounts) {
  const path = accountFile()
  const temporary = path + '.' + randomBytes(10).toString('hex') + '.tmp'
  await writeFile(temporary, JSON.stringify(accounts, null, 2), { flag: 'wx', mode: 0o600 })
  try { await rename(temporary, path) }
  finally { await rm(temporary, { force: true }) }
}

function withAccountLock(action) {
  const next = accountQueue.then(action)
  accountQueue = next.catch(() => {})
  return next
}

export async function createLocalManager(email, password) {
  const credentials = await hashPassword(password)
  await withAccountLock(async () => {
    const accounts = await localAccounts()
    if (accounts.some(account => account.email === email)) fail('A sign-in account already exists for this email.', 409)
    await writeLocalAccounts([...accounts, { email, name: email.split('@')[0], ...credentials }])
  })
  return () => withAccountLock(async () => {
    const accounts = await localAccounts()
    const remaining = accounts.filter(account => account.email !== email || account.salt !== credentials.salt)
    if (remaining.length !== accounts.length) await writeLocalAccounts(remaining)
  })
}

export async function resetLocalManagerPassword(email, password) {
  const credentials = await hashPassword(password)
  await withAccountLock(async () => {
    const accounts = await localAccounts()
    const account = accounts.find(user => user.email === email)
    if (!account) fail('A manager sign-in account was not found.', 404)
    Object.assign(account, credentials)
    await writeLocalAccounts(accounts)
    for (const [token, session] of sessions) {
      if (session.actor.email === email) sessions.delete(token)
    }
  })
}

async function matchesPassword(account, password) {
  const candidate = await hashPassword(password, account.salt)
  return timingSafeEqual(Buffer.from(candidate.hash, 'hex'), Buffer.from(account.hash, 'hex'))
}

const cookieName = 'revampfy_session'
const cookieOptions = { httpOnly: true, sameSite: 'strict', path: '/api' }

function sessionToken(req) {
  const key = cookieName + '='
  return req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(key))?.slice(key.length)
}

export function sessionActor(req) {
  const token = sessionToken(req)
  const session = sessions.get(token)
  if (!session) return null
  if (session.until > Date.now()) return session.actor
  sessions.delete(token)
  return null
}

function checkOrigin(req) {
  if (req.get('sec-fetch-site') && !['same-origin', 'none'].includes(req.get('sec-fetch-site'))) fail('Open the portal directly to update your account.', 403)
}

function countAttempt(key) {
  const now = Date.now()
  for (const [address, period] of attempts) if (period.until <= now) attempts.delete(address)
  const period = attempts.get(key) || { count: 0, until: now + loginWindow }
  if (period.count >= 12) fail('Too many sign-in attempts. Try again in a few minutes.', 429)
  attempts.set(key, period)
  period.count++
}

export async function localSignIn(req, res, state, resolveRole, recordActivity) {
  checkOrigin(req)
  const { email, password } = req.body ?? {}
  if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || password.length > 256) fail('Enter a valid email and password.', 400)
  const key = req.ip
  countAttempt(key)
  return withAccountLock(async () => {
    const accounts = await localAccounts()
    if (!accounts.length) fail('Local accounts have not been set up. Run npm run create-local-users in the project.', 503)
    const account = accounts.find(user => user.email === email.trim().toLowerCase())
    if (!await matchesPassword(account || accounts[0], password) || !account) fail('Email or password is incorrect.', 401)
    const role = resolveRole(state, account.email, accounts)
    if (!workspaceRoles.includes(role)) fail('This account has no workspace access.', 403)
    const actor = { email: account.email, name: account.name, role }

    const now = Date.now()
    for (const [token, session] of sessions) if (session.until <= now) sessions.delete(token)
    sessions.delete(sessionToken(req))
    const token = randomBytes(32).toString('base64url')
    sessions.set(token, { actor, until: now + lifetime })
    attempts.delete(key)
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: lifetime, secure: req.secure })
    await recordActivity?.(actor, 'Signed in')
    res.json(actor)
  })
}

export async function localUpdateProfile(req, res, recordActivity) {
  checkOrigin(req)
  const { name, password = '', currentPassword = '' } = req.body ?? {}
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 || /[\u0000-\u001f]/.test(name)) fail('Enter a display name of up to 80 characters.')
  if (typeof password !== 'string' || typeof currentPassword !== 'string' || currentPassword.length > 256) fail('Enter valid passwords.')
  if (password && (!currentPassword || password.length < 8 || password.length > 256)) fail('Enter your current password and a new password of 8 to 256 characters.')
  if (!password && currentPassword) fail('Enter a new password or clear the current password field.')
  const token = sessionToken(req)
  const key = 'profile:' + req.actor.email
  if (password) countAttempt(key)
  return withAccountLock(async () => {
    if (!sessionActor(req)) fail('Sign in to update your profile.', 401)
    const accounts = await localAccounts()
    const account = accounts.find(user => user.email === req.actor.email)
    if (!account) fail('This account could not be found.', 404)
    if (password) {
      if (!await matchesPassword(account, currentPassword)) fail('Current password is incorrect.', 400)
      Object.assign(account, await hashPassword(password))
    }
    account.name = name.trim()
    await writeLocalAccounts(accounts)
    if (password) {
      attempts.delete(key)
      for (const [sessionId, session] of sessions) if (sessionId !== token && session.actor.email === account.email) sessions.delete(sessionId)
    }
    const actor = { ...req.actor, name: account.name }
    await recordActivity?.(actor, password ? 'Updated profile and password' : 'Updated profile')
    res.json(actor)
  })
}

export async function localSignOut(req, res, recordActivity) {
  checkOrigin(req)
  const actor = sessionActor(req)
  sessions.delete(sessionToken(req))
  if (actor) await recordActivity?.(actor, 'Signed out')
  res.clearCookie(cookieName, { ...cookieOptions, secure: req.secure })
  res.status(204).end()
}
