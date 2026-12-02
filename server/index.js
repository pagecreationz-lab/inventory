import 'dotenv/config'
import express from 'express'
import nodemailer from 'nodemailer'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { active, change, fail, staffFields, status } from './model.js'
import { importCsv } from './imports.js'
import { supabase, readState, mutate } from './store.js'
import { invoicePdf } from './pdf.js'
import { documentStyle, invoiceFilename, postsSale } from '../shared/invoice.js'
import { staffRole } from '../shared/staff.js'
import { brandFor, logoError, prepareLogo } from './branding.js'
import { createLocalManager, localAccounts, localSignIn, localSignOut, localUpdateProfile, resetLocalManagerPassword, sessionActor, workspaceRoles } from './local-auth.js'

const app = express()
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY
if (supabase && (!publishableKey || !process.env.ADMIN_EMAIL?.trim())) throw new Error('Set SUPABASE_PUBLISHABLE_KEY and ADMIN_EMAIL for connected workspaces.')
const smtp = process.env.SMTP_HOST && process.env.SMTP_FROM ? nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === 'true',
  requireTLS: process.env.SMTP_SECURE !== 'true',
  disableFileAccess: true,
  disableUrlAccess: true,
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  connectionTimeout: 12000,
  greetingTimeout: 12000,
  socketTimeout: 30000
}) : null

app.disable('x-powered-by')
app.use(express.json({ limit: '512kb' }))
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
app.get('/api/config', async (_req, res) => {
  const { state } = await readState()
  const { name, workspace, accent, logo } = brandFor(state)
  res.json({
    demo: !supabase, emailConfigured: Boolean(smtp && supabase), branding: { name, workspace, accent, logo },
    ...(supabase ? { url: process.env.SUPABASE_URL, key: publishableKey } : {})
  })
})

function getRole(state, email, accounts = []) {
  if (protectedStaff(email, accounts)) return 'Super admin'
  const account = accounts.find(member => member.email === email)
  const member = state.staff.find(entry => entry.email === email)
  return member?.deletedAt ? undefined : member?.role || account?.role
}

function protectedStaff(email, accounts = []) {
  return email === process.env.ADMIN_EMAIL?.trim().toLowerCase() ||
    accounts.some(account => account.email === email && account.role === 'Super admin')
}

if (!supabase) {
  app.post('/api/auth/login', async (req, res) => localSignIn(req, res, (await readState()).state, getRole))
  app.post('/api/auth/logout', localSignOut)
}

app.use('/api', async (req, res, next) => {
  const { state } = await readState()
  let actor
  if (!supabase) {
    actor = sessionActor(req)
    if (!actor) fail('Sign in to access the workspace.', 401)
    req.accounts = await localAccounts()
    const account = req.accounts.find(record => record.email === actor.email)
    if (!account) fail('Sign in to access the workspace.', 401)
    actor = { ...actor, name: account.name }
  } else {
    const token = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!token) fail('Sign in to access the workspace.', 401)
    const { data, error } = await supabase.auth.getUser(token)
    if (error || !data.user?.email || !data.user.email_confirmed_at) fail('Sign in with a verified account.', 401)
    const email = data.user.email.toLowerCase()
    actor = { email, name: data.user.user_metadata?.name || email.split('@')[0] }
  }
  const role = getRole(state, actor.email, req.accounts)
  if (!workspaceRoles.includes(role)) fail('This account has no workspace access.', 403)
  req.actor = { ...actor, role }
  next()
})

if (!supabase) app.post('/api/profile', localUpdateProfile)

function authorize(req, state) {
  if (getRole(state, req.actor.email, req.accounts) !== req.actor.role) fail('Your workspace access changed. Refresh and sign in again.', 403)
}

function invoiceById(state, id) {
  const invoice = state.invoices.find(item => item.id === id && !item.deletedAt)
  if (!invoice) fail('Invoice was not found.', 404)
  return invoice
}

app.get('/api/workspace', async (req, res) => {
  const { state } = await readState()
  authorize(req, state)
  const configuredAdmin = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const staff = req.actor.role === 'Super admin' ? [
    ...active(state.staff).filter(member => member.email !== configuredAdmin),
    ...(req.accounts || []).filter(account => account.role && account.email !== configuredAdmin && !state.staff.some(member => member.email === account.email))
      .map(({ email, role }) => ({ id: email, email, role, protected: role === 'Super admin' })),
    ...(configuredAdmin ? [{ id: configuredAdmin, email: configuredAdmin, role: 'Super admin', protected: true }] : [])
  ] : []
  const assetById = new Map(state.assets.map(asset => [asset.id, asset]))
  const invoiceNumberById = new Map(state.invoices.map(invoice => [invoice.id, invoice.number]))
  const salesIds = new Set(state.invoices.filter(postsSale).map(invoice => invoice.id))
  const documents = active(state.invoices).map(invoice => ({ ...invoice, status: status(invoice) }))
  res.json({
    ...state, branding: brandFor(state), staff, actor: req.actor,
    assets: active(state.assets), categories: active(state.categories), customers: active(state.customers),
    invoices: documents.filter(postsSale), documents: documents.filter(document => !postsSale(document)), payments: active(state.payments),
    movements: state.movements.map(item => ({ ...item, assetName: assetById.get(item.assetId)?.name, invoiceNumber: invoiceNumberById.get(item.invoiceId) })),
    emails: state.emails.filter(item => salesIds.has(item.invoiceId)).map(item => ({ ...item, invoiceNumber: item.invoiceNumber ?? invoiceNumberById.get(item.invoiceId) }))
  })
})

app.post('/api/logo-preview', async (req, res) => {
  const logo = await prepareLogo(req.body?.logo)
  if (!logo) fail(logoError)
  res.json({ logo })
})

async function createManagerLogin(email, password) {
  if (!supabase) return createLocalManager(email, password)
  const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true })
  if (['email_exists', 'user_already_exists'].includes(error?.code)) fail('A sign-in account already exists for this email.', 409)
  if (error?.code === 'weak_password') fail('Choose a password that meets the Supabase password requirements.')
  if (error || !data?.user?.id) fail('Supabase could not create this manager account.', 502)
  return async () => {
    const { error: cleanupError } = await supabase.auth.admin.deleteUser(data.user.id)
    if (cleanupError) throw cleanupError
  }
}

function validateStaffPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
    fail('Use a password of at least 8 characters and at most 72 bytes.')
  }
}

async function saveStaff(req) {
  const fields = staffFields(req.body, req.actor)
  const { email, role } = fields
  if (protectedStaff(email, req.accounts)) fail('The initial admin account role cannot be changed here.')
  const { password = '', scopeRole, id } = req.body
  if (scopeRole !== undefined && (!workspaceRoles.includes(scopeRole) || (role !== scopeRole && (role !== 'Disabled' || !id)))) {
    fail('Choose the role for this staff list.')
  }
  function verifyRoleChange(state) {
    authorize(req, state)
    const existing = state.staff.find(member => member.email === email)
    const currentRole = getRole(state, email, req.accounts)
    const previousRole = staffRole({ role: currentRole, previousRole: existing?.previousRole })
    if ((password !== '' || (scopeRole !== undefined && !id)) && currentRole) fail('A workspace role already exists for this email.', 409)
    if (id && (existing?.deletedAt || (scopeRole !== undefined && ((existing?.id ?? email) !== id || previousRole !== scopeRole)))) {
      fail('This account changed. Reopen its current role and try again.', 409)
    }
    return previousRole
  }
  const saveRole = () => mutate(state => {
    const previousRole = verifyRoleChange(state)
    const revision = id && Object.hasOwn(req.body, 'revision') ? { revision: req.body.revision } : {}
    return change(state, 'staff', { ...fields, previousRole, ...revision }, req.actor)
  })
  if (password === '') return saveRole()
  if (role !== 'Manager') fail('Set an initial password only for a new manager.')
  validateStaffPassword(password)

  const { state } = await readState()
  verifyRoleChange(state)
  const removeLogin = await createManagerLogin(email, password)
  let member
  try {
    member = await saveRole()
  } catch (error) {
    // If the write response was lost, keep the login for any role that was saved.
    try {
      const { state: current } = await readState()
      member = active(current.staff).find(entry => entry.email === email)
      if (!member) await removeLogin()
    } catch {
      fail('Account setup could not be verified. Check workspace access before trying again.', 503)
    }
    if (member?.role !== 'Manager') throw error
  }
  return member
}

async function deleteStaff(req) {
  const { email } = staffFields({ email: req.body.email, role: 'Disabled' }, req.actor)
  if (protectedStaff(email, req.accounts)) fail('The initial admin cannot be deleted.', 403)
  return mutate(state => {
    authorize(req, state)
    const role = getRole(state, email, req.accounts)
    if (!role) fail('This workspace role was not found.', 404)
    return change(state, 'staff-delete', { ...req.body, email, role }, req.actor)
  })
}

async function findSupabaseManager(email) {
  const perPage = 100
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage })
    if (error) fail('Supabase could not look up this manager account.', 502)
    const account = data.users.find(user => !user.is_sso_user && user.email?.toLowerCase() === email)
    if (account) return account
    if (data.users.length < perPage) fail('A manager sign-in account was not found.', 404)
  }
}

async function resetManagerPassword(req) {
  const { email } = staffFields({ email: req.body.email, role: 'Manager' }, req.actor)
  const { password } = req.body
  validateStaffPassword(password)
  async function verifyManagerRole() {
    const { state } = await readState()
    authorize(req, state)
    if (getRole(state, email, req.accounts) !== 'Manager') fail('Select an active manager account.', 404)
  }
  await verifyManagerRole()
  if (!supabase) {
    await resetLocalManagerPassword(email, password)
  } else {
    const account = await findSupabaseManager(email)
    if (!account.email_confirmed_at) fail('Confirm this manager’s email in Supabase before resetting the password.')
    await verifyManagerRole()
    const { error } = await supabase.auth.admin.updateUserById(account.id, { password })
    if (error?.code === 'weak_password') fail('Choose a password that meets the Supabase password requirements.')
    if (error) fail('Supabase could not reset this manager’s password.', 502)
  }
  return { ok: true }
}

app.post('/api/actions/:action', async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) fail('Invalid request.')
  if (req.params.action === 'staff') return res.json(await saveStaff(req))
  if (req.params.action === 'staff-delete') return res.json(await deleteStaff(req))
  if (req.params.action === 'staff-password') return res.json(await resetManagerPassword(req))
  if (req.params.action === 'branding' && req.actor.role !== 'Super admin') fail('This action requires a super admin.', 403)
  if (['branding', 'invoice'].includes(req.params.action) && req.body.logo) {
    const logo = await prepareLogo(req.body.logo)
    if (!logo) fail(logoError)
    req.body.logo = logo
  }
  const result = await mutate(state => {
    authorize(req, state)
    if (req.params.action === 'import') return importCsv(state, req.body, req.actor)
    return change(state, req.params.action, req.body, req.actor)
  })
  res.json(result)
})

app.get('/api/invoices/:id/pdf', async (req, res) => {
  const { state } = await readState()
  authorize(req, state)
  const invoice = invoiceById(state, req.params.id)
  res.attachment(invoiceFilename(invoice.number)).send(await invoicePdf(invoice, brandFor(state)))
})

app.post('/api/invoices/:id/email', async (req, res) => {
  if (!smtp || !supabase) fail('Live email requires an SMTP provider and a connected Supabase workspace.', 503)
  const id = randomUUID()
  const { invoice, recipient, branding } = await mutate(state => {
    authorize(req, state)
    const invoice = invoiceById(state, req.params.id)
    const recipient = state.customers.find(customer => customer.id === invoice.customer.id && !customer.deletedAt)?.email
    if (!recipient) fail('Add an email address to the customer record first.')
    const recent = state.emails.find(email => email.invoiceId === invoice.id && email.invoiceRevision === invoice.revision && Date.now() - Date.parse(email.at) < 120000 && ['Sending', 'Sent'].includes(email.status))
    if (recent) fail('An email for this invoice was requested recently.', 409)
    state.emails.unshift({ id, invoiceId: invoice.id, invoiceNumber: invoice.number, invoiceRevision: invoice.revision, recipient, at: new Date().toISOString(), status: 'Sending' })
    return { invoice, recipient, branding: brandFor(state) }
  })
  let message
  try {
    const business = branding.businessName
    const label = documentStyle(invoice).label
    message = await smtp.sendMail({
      from: { name: business, address: process.env.SMTP_FROM.match(/<([^<>]+)>\s*$/)?.[1] || process.env.SMTP_FROM },
      to: { address: recipient, name: '' }, replyTo: branding.supportEmail || undefined, subject: label + ' ' + invoice.number + ' from ' + business,
      text: 'Hello ' + invoice.customer.name + ',\n\nYour ' + label.toLowerCase() + ' ' + invoice.number + ' is attached.' +
        (postsSale(invoice) ? ' Payment is due on ' + invoice.dueDate + '.' : '') + '\n\n' + business,
      attachments: [{ filename: invoiceFilename(invoice.number), content: await invoicePdf(invoice, branding) }]
    })
    if (!message.accepted?.length) throw new Error('SMTP rejected the recipient')
  } catch (error) {
    console.error('Invoice email error:', error.code || error.message)
    await mutate(state => { state.emails.find(email => email.id === id).status = 'Failed' })
    fail('The email provider could not send this invoice.', 502)
  }
  await mutate(state => {
    const entry = state.emails.find(email => email.id === id)
    Object.assign(entry, { status: 'Sent', messageId: message.messageId })
    const current = state.invoices.find(item => item.id === invoice.id && !item.deletedAt)
    if (current && current.revision === invoice.revision) current.sentAt = entry.at
  })
  res.json({ ok: true })
})

app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }))
app.use(express.static(resolve('dist')))
app.get('/{*path}', (_req, res) => res.sendFile(resolve('dist/index.html')))
app.use((error, _req, res, _next) => {
  const code = error.status || 500
  if (!error.status) console.error(error)
  res.status(code).json({ error: error.status ? error.message : 'The workspace service could not complete the request.' })
})

export default app

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const host = process.env.HOST || '127.0.0.1'
  if (!supabase && !['127.0.0.1', '::1', 'localhost'].includes(host)) throw new Error('Local credential mode requires a loopback HOST. Connect Supabase for a hosted workspace.')
  const port = Number(process.env.PORT || 4000)
  app.listen(port, host, () => console.log('Revampfy API listening on port ' + port))
}
