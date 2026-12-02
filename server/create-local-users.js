import 'dotenv/config'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { accountFile, hashPassword } from './local-auth.js'

const credentials = [
  { email: 'admin@revampfy.test', name: 'Workspace Admin', role: 'Super admin', password: 'Admin123' },
  { email: 'manager@revampfy.test', name: 'Workspace Manager', role: 'Manager', password: 'Manager123' }
]
const accounts = await Promise.all(credentials.map(async ({ password, ...identity }) => {
  return { ...identity, ...await hashPassword(password) }
}))

const path = accountFile()
try {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(accounts, null, 2), { flag: 'wx', mode: 0o600 })
  console.table(credentials.map(({ role, email, password }) => ({ role, email, password })))
} catch (error) {
  if (error.code !== 'EEXIST') throw error
  process.exitCode = 1
  console.error('Local accounts already exist. Existing credentials were preserved.')
}
