import { randomUUID } from 'node:crypto'
import { invoiceBrandModes, invoiceBrandNameMax, invoiceStyles, minimumLogoScale } from '../shared/branding.js'
import { gstAmounts, gstModes, gstSections, gstTemplate, roundMoney } from '../shared/gst.js'
import { documentStyle, documentType, documentTypes, invoiceTax, postsSale, receiptLine } from '../shared/invoice.js'
import { adminInventory, inventoryScope, sharedInventory } from '../shared/inventory.js'
import { staffRole } from '../shared/staff.js'
import { logoError, validLogo } from './branding.js'

export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' })
export const round = roundMoney

export const templates = Object.keys(invoiceStyles)

export function status(invoice) {
  if (!postsSale(invoice)) return invoice.sentAt ? 'Sent' : documentType(invoice) === 'receipt' ? 'Issued' : 'Unsent'
  if (invoice.paid >= invoice.total) return 'Paid'
  if (invoice.dueDate < today()) return 'Overdue'
  if (invoice.paid) return 'Partial'
  return invoice.sentAt ? 'Sent' : 'Unsent'
}

export function freshState() {
  const categories = [
    { id: 'laptops', name: 'Laptops', description: 'Portable computers for work and everyday use.' },
    { id: 'computers', name: 'Computers', description: 'Desktop systems and workstations.' },
    { id: 'licenses', name: 'Licenses', description: 'Software subscriptions and digital licenses.' },
    { id: 'accessories', name: 'Accessories', description: 'Peripherals, displays, and other add-ons.' }
  ]
  return { categories, assets: [], customers: [], invoices: [], movements: [], payments: [], emails: [], staff: [], activity: [], nextInvoice: 1, nextDocumentNumbers: {} }
}

export const invoiceNumber = next => 'INV-' + String(next).padStart(4, '0')
export const sellingPrice = asset => round(asset.price * (1 - asset.discount / 100))

export function fail(message, code = 400) {
  throw Object.assign(new Error(message), { status: code })
}

function required(value, label, max = 120) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail(label + ' is required and must be at most ' + max + ' characters.')
  return value.trim()
}

function number(value, label, { min = 0, max = 1e9, integer = false } = {}) {
  if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '' || !Number.isFinite(Number(value)) || Number(value) < min || Number(value) > max || (integer && !Number.isInteger(Number(value)))) fail('Enter a valid ' + label + '.')
  return round(Number(value))
}

export function active(records) {
  return records.filter(record => !record.deletedAt)
}

function entity(items, id, label) {
  const item = items.find(record => record.id === id && !record.deletedAt)
  if (!item) fail(label + ' was not found.', 404)
  return item
}

export function canViewInvoice(invoice, actor, findInvoice) {
  if (actor.role === 'Super admin') return true
  // Older invoices have no recorded creator. Keep them private.
  if (inventoryScope(invoice) !== sharedInventory || invoice.createdByRole !== 'Manager') return false
  if (!invoice.receipt) return true
  const source = findInvoice(invoice.receipt.invoiceId)
  return source?.createdByRole === 'Manager' && inventoryScope(source) === sharedInventory
}

export function requireInventoryScope(scope, actor) {
  if (scope !== sharedInventory && scope !== adminInventory) fail('Choose an inventory.')
  if (scope === adminInventory && actor.role !== 'Super admin') fail('This inventory requires a super admin.', 403)
  return scope
}

export function newInvoiceScope(actor) {
  return actor.role === 'Super admin' ? adminInventory : sharedInventory
}

function catalogEntity(records, id, label, actor, scope) {
  const record = entity(records, id, label)
  const actual = inventoryScope(record)
  if ((actual === adminInventory && actor.role !== 'Super admin') || (scope !== undefined && actual !== scope)) fail(label + ' was not found.', 404)
  return record
}

function catalogScope(records, body, label, actor) {
  return body.id
    ? inventoryScope(catalogEntity(records, body.id, label, actor, body.inventoryScope))
    : requireInventoryScope(body.inventoryScope ?? sharedInventory, actor)
}

export function workspaceInvoice(state, id, actor) {
  const invoice = entity(state.invoices, id, 'Invoice')
  if (!canViewInvoice(invoice, actor, sourceId => state.invoices.find(item => item.id === sourceId))) fail('Invoice was not found.', 404)
  return invoice
}

function checkRevision(record, request) {
  if (Object.hasOwn(request, 'revision') && (record.revision ?? null) !== request.revision) {
    fail('This record has changed. Reopen it and try again.', 409)
  }
}

function remove(record) {
  record.deletedAt = new Date().toISOString()
  return { id: record.id, deleted: true }
}

function emailAddress(value, requiredEmail = true) {
  const email = String(value ?? '').trim().toLowerCase()
  if ((!email && requiredEmail) || (email && (!/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) || email.length > 254))) fail('Enter a valid email address.')
  return email
}

function brandName(value, label, max) {
  const name = required(value, label, max)
  if (/[\r\n\u0000-\u001F]/.test(name)) fail('Enter a single line for ' + label.toLowerCase() + '.')
  return name
}

function recordDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) fail('Enter a valid date.')
  return value
}

function makeLine(asset, quantity, discount) {
  return { assetId: asset.id, name: asset.name, sku: asset.sku, category: asset.category, cost: asset.cost, price: asset.price, quantity, discount, total: round(asset.price * (1 - discount / 100) * quantity) }
}

function invoiceGstDetails(input) {
  if (!input || typeof input !== 'object' || !Object.hasOwn(gstModes, input.mode)) fail('Select a GST treatment.')
  const details = { mode: input.mode, reverseCharge: input.reverseCharge === true }
  for (const { fields } of gstSections) {
    for (const { key, label, required: isRequired, type, max = 120 } of fields) {
      const raw = input[key] ?? ''
      if (typeof raw !== 'string' || raw.trim().length > max) fail('Enter a valid ' + label + '.')
      const value = isRequired ? required(raw, label, max) : raw.trim()
      if (!value) continue
      if (type === 'date') recordDate(value)
      if (type === 'datetime-local') {
        if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) fail('Enter a valid ' + label + '.')
        recordDate(value.slice(0, 10))
      }
      if (type === 'number') number(value, label, { max: 1e6 })
      if (key.endsWith('Gstin') && !/^[a-z0-9]{15}$/i.test(value)) fail(label + ' must contain 15 letters or digits.')
      if (key.endsWith('Code') && !/^\d{2}$/.test(value)) fail(label + ' must contain two digits.')
      details[key] = key.endsWith('Gstin') ? value.toUpperCase() : type === 'email' ? emailAddress(value) : value
    }
  }
  return details
}

function gstLine(item, line) {
  const hsn = required(item.hsn, 'HSN / SAC', 8)
  if (!/^(?:\d{4}|\d{6}|\d{8})$/.test(hsn)) fail('Enter a 4, 6 or 8 digit HSN / SAC.')
  return {
    ...line, hsn, unit: required(item.unit, 'Unit', 12),
    partNumber: String(item.partNumber ?? '').trim().slice(0, 48), description: String(item.description ?? '').trim().slice(0, 200),
    shipped: item.shipped === '' || item.shipped == null ? line.quantity : number(item.shipped, 'shipped quantity', { max: 1e6, integer: true }),
    gstRate: number(item.gstRate, 'GST rate', { max: 100 })
  }
}

function save(items, id, fields, label) {
  if (!id) {
    items.unshift({ id: randomUUID(), ...fields })
    return items[0]
  }
  return Object.assign(entity(items, id, label), fields)
}

function saveRecord(items, body, fields, label) {
  if (body.id) checkRevision(entity(items, body.id, label), body)
  return save(items, body.id, { ...fields, revision: randomUUID() }, label)
}

function invoiceInventory(state, invoice, previous) {
  const changes = new Map()
  for (const [lines, sign] of [[previous?.lines || [], -1], [invoice.lines, 1]]) {
    for (const line of lines) {
      const count = changes.get(line.assetId) || { quantity: 0, originalQty: 0, originalCost: 0 }
      count.quantity += sign * line.quantity
      if (sign < 0) {
        count.originalQty += line.quantity
        count.originalCost += line.cost * line.quantity
      }
      changes.set(line.assetId, count)
    }
  }
  for (const [assetId, { quantity, originalCost, originalQty }] of changes) {
    if (quantity === 0) continue
    const asset = state.assets.find(asset => asset.id === assetId)
    if (!asset || inventoryScope(asset) !== inventoryScope(invoice)) fail('An asset linked to this invoice could not be found.', 409)
    if (quantity > 0 && asset.deletedAt) fail('A deleted asset cannot be added to an invoice.', 409)
    if (quantity > asset.stock) fail('Only ' + asset.stock + ' additional units of ' + asset.name + ' are available.')
    const unitCost = quantity < 0 ? round(originalCost / originalQty) : asset.cost
    if (quantity < 0) asset.cost = round((asset.cost * asset.stock - unitCost * quantity) / (asset.stock - quantity))
    asset.stock -= quantity
    asset.revision = randomUUID()
    state.movements.unshift({
      id: randomUUID(), assetId, invoiceId: invoice.id, type: quantity > 0 ? 'Sale' : 'Sale reversal',
      quantity: Math.abs(quantity), unitCost, date: previous ? today() : invoice.date
    })
  }
}

function requireInvoiceIdle(state, invoice) {
  if (state.emails.some(entry => entry.invoiceId === invoice.id && entry.status === 'Sending' && Date.now() - Date.parse(entry.at) < 120000)) {
    fail('Wait for the invoice email to finish sending before making this change.', 409)
  }
}

function selectInvoiceNumber(state, previous, requested, type, scope) {
  const value = requested ?? ''
  if (typeof value !== 'string' || (value.trim() && !/^[a-z0-9][a-z0-9._\/-]{0,31}$/i.test(value.trim()))) {
    fail('Use up to 32 letters, digits, periods, hyphens, underscores, or slashes in the invoice number. Start with a letter or digit.')
  }
  const reserved = new Set(state.invoices.filter(invoice => invoice.id !== previous?.id && inventoryScope(invoice) === scope)
    .flatMap(invoice => [invoice.number, ...(invoice.previousNumbers || [])]).map(number => number.toUpperCase()))
  const chosen = value.trim() || previous?.number
  if (chosen) {
    if (reserved.has(chosen.toUpperCase())) fail('This invoice number has already been used.', 409)
    return chosen
  }
  let generated
  if (type === 'invoice' && scope === sharedInventory) {
    do { generated = invoiceNumber(state.nextInvoice++) } while (reserved.has(generated))
  } else {
    const counters = scope === adminInventory ? (state.nextAdminDocumentNumbers ??= {}) : (state.nextDocumentNumbers ??= {})
    let next = counters[type] ?? 1
    do { generated = documentTypes[type].prefix + '-' + String(next++).padStart(4, '0') } while (reserved.has(generated))
    counters[type] = next
  }
  return generated
}

function receiptDetails(source, payment) {
  return {
    date: payment.date, dueDate: payment.date, customer: { ...source.customer },
    billFrom: source.billFrom,
    lines: [receiptLine(source.number, payment.amount)], total: payment.amount, paid: 0, cost: 0,
    receipt: { invoiceId: source.id, invoiceNumber: source.number, sourceType: documentType(source), paymentId: payment.id, method: payment.method }
  }
}

function documentBrandingMode(requested, fallback) {
  if (requested === undefined) return fallback
  if (typeof requested !== 'string' || !Object.hasOwn(invoiceBrandModes, requested)) fail('Choose Logo or Brand name for the document header.')
  return requested
}

function documentHeaderName(requested, fallback) {
  if (requested === undefined) return fallback
  if (typeof requested === 'string' && !requested.trim()) return undefined
  return brandName(requested, 'Brand name', invoiceBrandNameMax)
}

function saveReceipt(state, body, previous, actor) {
  const payment = entity(state.payments, body.paymentId ?? previous?.receipt.paymentId, 'Payment')
  const source = workspaceInvoice(state, payment.invoiceId, actor)
  if (previous && previous.receipt.paymentId !== payment.id) fail('Create another receipt for a different payment.')
  if (active(state.invoices).some(record => record.id !== previous?.id && record.receipt?.paymentId === payment.id)) fail('A receipt already exists for this payment.', 409)
  const { template = 'Modern' } = body
  if (!templates.includes(template) || template === gstTemplate) fail('Select a standard PDF template for the receipt.')
  const brandingMode = documentBrandingMode(body.brandingMode, previous ? previous.brandingMode : source.brandingMode)
  const headerName = documentHeaderName(body.headerName, previous ? previous.headerName : source.headerName)
  const logoScale = number(body.logoScale ?? previous?.logoScale ?? source.logoScale ?? 100, 'logo size', { min: minimumLogoScale, max: 100, integer: true })
  const scope = previous ? inventoryScope(previous) : newInvoiceScope(actor)
  const receiptNumber = selectInvoiceNumber(state, previous, body.number, 'receipt', scope)
  const receipt = {
    logo: source.logo, logoScale: source.logoScale, accent: source.accent,
    ...previous, ...receiptDetails(source, payment), id: previous?.id || randomUUID(), type: 'receipt',
    number: receiptNumber, template, logoScale, brandingMode, headerName, createdByRole: previous ? previous.createdByRole : actor.role, inventoryScope: scope,
    revision: randomUUID(), sentAt: undefined, notes: String(body.notes ?? '').trim().slice(0, 1000),
    ...(previous && receiptNumber !== previous.number ? { previousNumbers: [...new Set([...(previous.previousNumbers || []), previous.number])] } : {})
  }
  if (previous) state.invoices[state.invoices.indexOf(previous)] = receipt
  else state.invoices.unshift(receipt)
  return receipt
}

function syncPaymentReceipts(state, invoice, payment) {
  for (const receipt of active(state.invoices).filter(record => record.receipt?.paymentId === payment.id)) {
    requireInvoiceIdle(state, receipt)
    if (payment.deletedAt) remove(receipt)
    else Object.assign(receipt, receiptDetails(invoice, payment), { sentAt: undefined, revision: randomUUID() })
  }
}

function billFromDetails(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Enter valid Bill From details.')
  const { name = '', address = '', email = '' } = value
  if (typeof name !== 'string' || name.trim().length > 80 || /[\r\n\u0000-\u001f]/.test(name)) fail('Enter a billing name of up to 80 characters.')
  if (typeof address !== 'string' || address.trim().length > 240) fail('Enter a billing address of up to 240 characters.')
  if (typeof email !== 'string') fail('Enter a valid billing email.')
  return { name: name.trim(), address: address.trim(), email: emailAddress(email, false) }
}

export function staffFields(body, actor) {
  if (actor.role !== 'Super admin') fail('This action requires a super admin.', 403)
  const email = emailAddress(body.email)
  if (!['Manager', 'Super admin', 'Disabled'].includes(body.role)) fail('Select a role.')
  if (email === actor.email) fail('Your own role cannot be changed here.')
  return { email, role: body.role }
}

export function change(state, action, body, actor, { allowInvoiceUnitPrice = false } = {}) {
  const { assets, categories, customers, invoices, movements, payments, staff } = state
  switch (action) {
    case 'branding': {
      if (actor.role !== 'Super admin') fail('This action requires a super admin.', 403)
      if (typeof body.accent !== 'string' || !/^#[0-9a-f]{6}$/i.test(body.accent)) fail('Select a valid accent color.')
      if (!validLogo(body.logo)) fail(logoError)
      state.branding = {
        name: brandName(body.name, 'Brand name', 35), workspace: brandName(body.workspace, 'Workspace name', 60),
        businessName: brandName(body.businessName, 'Invoice business name', 80), accent: body.accent.toLowerCase(), logo: body.logo,
        invoiceAddress: String(body.invoiceAddress ?? '').trim().slice(0, 240),
        supportEmail: emailAddress(body.supportEmail, false)
      }
      return state.branding
    }
    case 'asset': {
      const scope = catalogScope(assets, body, 'Asset', actor)
      const sku = required(body.sku, 'SKU', 40).toUpperCase()
      if (active(assets).some(asset => inventoryScope(asset) === scope && asset.sku === sku && asset.id !== body.id)) fail('This SKU is already in use.')
      catalogEntity(categories, body.category, 'Category', actor, scope)
      const { description } = body
      if (description !== undefined && (typeof description !== 'string' || description.trim().length > 300)) {
        fail('Enter an asset description of up to 300 characters.')
      }
      const fields = {
        name: required(body.name, 'Product name'), sku, category: body.category, inventoryScope: scope,
        ...(description === undefined ? {} : { description: description.trim() }),
        cost: number(body.cost, 'purchase price'), price: number(body.price, 'selling price'),
        discount: number(body.discount ?? 0, 'discount', { max: 100 }),
        threshold: number(body.threshold ?? 5, 'stock threshold', { max: 1e6, integer: true })
      }
      const opening = body.id ? 0 : number(body.stock ?? 0, 'opening stock', { max: 1e6, integer: true })
      const asset = saveRecord(assets, body, body.id ? fields : { ...fields, stock: opening }, 'Asset')
      if (opening) movements.unshift({ id: randomUUID(), assetId: asset.id, type: 'Purchase', quantity: opening, unitCost: asset.cost, date: today() })
      return asset
    }
    case 'asset-delete': {
      const asset = catalogEntity(assets, body.id, 'Asset', actor)
      checkRevision(asset, body)
      return remove(asset)
    }
    case 'purchase': {
      const asset = catalogEntity(assets, body.id, 'Asset', actor, body.inventoryScope)
      const quantity = number(body.quantity, 'quantity', { min: 1, max: 1e6, integer: true })
      const unitCost = number(body.unitCost, 'unit cost')
      const date = recordDate(body.date)
      asset.cost = round((asset.cost * asset.stock + unitCost * quantity) / (asset.stock + quantity))
      asset.stock += quantity
      asset.revision = randomUUID()
      movements.unshift({ id: randomUUID(), assetId: asset.id, type: 'Purchase', quantity, unitCost, date })
      return asset
    }
    case 'category': {
      const scope = catalogScope(categories, body, 'Category', actor)
      const name = required(body.name, 'Category name')
      if (active(categories).some(category => inventoryScope(category) === scope && category.name.toLowerCase() === name.toLowerCase() && category.id !== body.id)) fail('This category already exists.')
      return saveRecord(categories, body, { name, inventoryScope: scope, description: String(body.description ?? '').trim().slice(0, 300) }, 'Category')
    }
    case 'category-delete': {
      const category = catalogEntity(categories, body.id, 'Category', actor)
      checkRevision(category, body)
      const products = active(assets).filter(asset => asset.category === category.id)
      if (products.length) {
        if (!body.replacement || body.replacement === category.id) fail('Select a category to receive the products first.')
        const replacement = catalogEntity(categories, body.replacement, 'Replacement category', actor, inventoryScope(category))
        for (const product of products) Object.assign(product, { category: replacement.id, revision: randomUUID() })
      }
      return remove(category)
    }
    case 'customer':
      return saveRecord(customers, body, {
        inventoryScope: catalogScope(customers, body, 'Customer', actor),
        name: required(body.name, 'Customer name'), email: emailAddress(body.email, false), company: String(body.company ?? '').trim().slice(0, 120),
        ...(body.address !== undefined ? { address: String(body.address ?? '').trim().slice(0, 300) } : {})
      }, 'Customer')
    case 'customer-delete': {
      const customer = catalogEntity(customers, body.id, 'Customer', actor)
      checkRevision(customer, body)
      return remove(customer)
    }
    case 'invoice': {
      const previous = body.id ? workspaceInvoice(state, body.id, actor) : null
      const scope = previous ? inventoryScope(previous) : newInvoiceScope(actor)
      const type = body.type ?? documentType(previous)
      if (typeof type !== 'string' || !Object.hasOwn(documentTypes, type)) fail('Choose a document type.')
      const isSale = postsSale({ type })
      if (previous) {
        checkRevision(previous, body)
        requireInvoiceIdle(state, previous)
        if (type !== documentType(previous)) fail('Create a new document to use a different type.')
        if (previous.paid && previous.customer.id !== body.customerId) fail('Delete the recorded payments before changing the customer.', 409)
      }
      if (type === 'receipt') return saveReceipt(state, body, previous, actor)
      if (body.inventoryScope !== undefined && scope !== body.inventoryScope) fail('Choose products and customers from this invoice’s inventory.')
      const { id, name, email, company, address } = previous && previous.customer.id === body.customerId
        ? previous.customer : catalogEntity(customers, body.customerId, 'Customer', actor, scope)
      const date = recordDate(body.date)
      const dueDate = recordDate(body.dueDate)
      if (date > today()) fail('The invoice date cannot be in the future.')
      if (dueDate < date) fail(documentStyle({ type }).dueLabel + ' must be on or after the issue date.')
      if (!templates.includes(body.template)) fail('Select an invoice template.')
      if (!Array.isArray(body.lines) || !body.lines.length || body.lines.length > 100) fail('Add between 1 and 100 invoice items.')
      if (body.template === gstTemplate && !isSale) fail('Choose a standard PDF template for this document.')
      const gst = body.template === gstTemplate ? invoiceGstDetails(body.gst) : null
      const logo = body.logo === undefined ? previous?.logo ?? null : body.logo
      const brandingMode = documentBrandingMode(body.brandingMode, previous?.brandingMode)
      const headerName = documentHeaderName(body.headerName, previous?.headerName)
      const logoScale = number(body.logoScale ?? previous?.logoScale ?? 100, 'logo size', { min: minimumLogoScale, max: 100, integer: true })
      const accent = body.accent === undefined ? previous?.accent ?? null : body.accent
      if (logo !== null && logo !== previous?.logo && !validLogo(logo)) fail(logoError)
      if (accent !== null && (typeof accent !== 'string' || !/^#[0-9a-f]{6}$/i.test(accent))) fail('Select a valid invoice color.')
      const billFrom = gst ? undefined : body.billFrom === undefined ? previous?.billFrom : billFromDetails(body.billFrom)
      if (previous && active(payments).some(payment => payment.invoiceId === previous.id && payment.date < date)) fail('The invoice date cannot be after a recorded payment.')
      const usedSources = new Set()
      const lines = body.lines.map(item => {
        if (!item || typeof item !== 'object') fail('Enter a valid invoice item.')
        let asset
        if (previous && item.sourceIndex != null) {
          const historical = previous.lines[item.sourceIndex]
          if (!Number.isInteger(item.sourceIndex) || usedSources.has(item.sourceIndex) || historical?.assetId !== item.assetId) fail('An invoice item changed. Reopen the invoice and try again.', 409)
          usedSources.add(item.sourceIndex)
          asset = { ...historical, id: historical.assetId }
        } else {
          asset = catalogEntity(assets, item.assetId, 'Asset', actor, scope)
        }
        const quantity = number(item.quantity, 'quantity', { min: 1, max: 1e6, integer: true })
        const discount = number(item.discount ?? (type === 'purchase-order' ? 0 : asset.discount), 'discount', { max: 100 })
        if (type === 'purchase-order') asset = { ...asset, price: number(item.unitPrice ?? (item.sourceIndex != null ? asset.price : asset.cost), 'unit cost') }
        else if (allowInvoiceUnitPrice && item.unitPrice !== undefined) asset = { ...asset, price: number(item.unitPrice, 'unit price') }
        const line = makeLine(asset, quantity, discount)
        return gst ? gstLine(item, line) : line
      })
      const totals = gst ? gstAmounts(lines, gst.mode, number(body.gst.roundOff ?? 0, 'round-off adjustment', { min: -1, max: 1 }), gst.reverseCharge) : null
      if (totals && (totals.total < 0 || totals.taxable >= 1e12 || totals.total >= 1e12)) fail('Enter a GST invoice total from INR 0 to less than INR 1,00,000 crore.')
      const taxRate = gst ? 0 : number(body.taxRate === '' ? 0 : body.taxRate ?? previous?.tax?.rate ?? 0, 'tax rate', { max: 100 })
      const tax = totals ? null : invoiceTax(lines, taxRate)
      const total = totals?.total ?? tax.total
      const paid = previous?.paid ?? 0
      if (total < paid) fail('The new invoice total cannot be less than the amount already paid.')
      const numberForInvoice = selectInvoiceNumber(state, previous, gst ? undefined : body.number, type, scope)
      const previousNumbers = [...new Set([...(previous?.previousNumbers || []), ...(previous && previous.number !== numberForInvoice ? [previous.number] : [])])]
      const invoice = {
        id: previous?.id || randomUUID(), type, number: numberForInvoice, customer: { id, name, email, company, ...(address !== undefined ? { address } : {}) }, date, dueDate,
        template: body.template, lines: totals?.items || lines, total, paid, revision: randomUUID(),
        createdByRole: previous ? previous.createdByRole : actor.role, inventoryScope: scope,
        ...(previousNumbers.length ? { previousNumbers } : {}),
        ...(logo !== null ? { logo } : {}), ...(logoScale !== 100 ? { logoScale } : {}), ...(brandingMode ? { brandingMode } : {}),
        ...(headerName ? { headerName } : {}),
        ...(accent ? { accent: accent.toLowerCase() } : {}), ...(billFrom ? { billFrom } : {}),
        ...(taxRate ? { tax: { rate: tax.rate, subtotal: tax.subtotal, amount: tax.amount } } : {}),
        ...(totals ? { gst: { ...gst, taxable: totals.taxable, tax: totals.tax, taxes: totals.taxes, breakdown: totals.breakdown, roundOff: totals.roundOff } } : {}),
        cost: round(lines.reduce((sum, line) => sum + line.quantity * line.cost, 0)),
        notes: String(body.notes ?? '').trim().slice(0, 1000)
      }
      if (isSale) invoiceInventory(state, invoice, previous)
      if (previous) invoices[invoices.indexOf(previous)] = invoice
      else invoices.unshift(invoice)
      return invoice
    }
    case 'invoice-delete': {
      const invoice = workspaceInvoice(state, body.id, actor)
      checkRevision(invoice, body)
      requireInvoiceIdle(state, invoice)
      if (invoice.paid || active(payments).some(payment => payment.invoiceId === invoice.id)) fail('Delete this invoice’s payments before deleting the invoice.', 409)
      if (postsSale(invoice)) invoiceInventory(state, { ...invoice, lines: [] }, invoice)
      return remove(invoice)
    }
    case 'payment': {
      const invoice = workspaceInvoice(state, body.id, actor)
      if (!postsSale(invoice)) fail('Record payments against an invoice or bill.')
      const previous = body.paymentId ? entity(payments, body.paymentId, 'Payment') : null
      if (previous) {
        if (previous.invoiceId !== invoice.id) workspaceInvoice(state, previous.invoiceId, actor)
        if (previous.invoiceId !== invoice.id) fail('This payment belongs to a different invoice.')
        checkRevision(previous, body)
      }
      const alreadyPaid = round(invoice.paid - (previous?.amount ?? 0))
      const amount = number(body.amount, 'payment amount', { min: 0.01, max: round(invoice.total - alreadyPaid) })
      const date = recordDate(body.date)
      if (date < invoice.date || date > today()) fail('The payment date must fall between the invoice date and today.')
      const method = required(body.method, 'Payment method', 40)
      invoice.paid = round(alreadyPaid + amount)
      invoice.revision = randomUUID()
      const payment = save(payments, body.paymentId, { invoiceId: invoice.id, amount, date, method, revision: randomUUID() }, 'Payment')
      if (previous) syncPaymentReceipts(state, invoice, payment)
      return payment
    }
    case 'payment-delete': {
      const payment = entity(payments, body.id, 'Payment')
      const invoice = workspaceInvoice(state, payment.invoiceId, actor)
      checkRevision(payment, body)
      invoice.paid = round(invoice.paid - payment.amount)
      invoice.revision = randomUUID()
      const removed = remove(payment)
      syncPaymentReceipts(state, invoice, payment)
      return removed
    }
    case 'staff': {
      const fields = staffFields(body, actor)
      const existing = staff.find(member => member.email === fields.email)
      if (fields.role === 'Disabled') fields.previousRole = staffRole(existing || { role: body.previousRole || 'Manager' })
      fields.revision = randomUUID()
      if (existing?.deletedAt) {
        delete existing.deletedAt
        return Object.assign(existing, { ...fields, id: randomUUID() })
      }
      if (existing) checkRevision(existing, body)
      return save(staff, existing?.id, fields, 'Staff member')
    }
    case 'staff-delete': {
      const { email, role } = staffFields(body, actor)
      const existing = staff.find(member => member.email === email)
      if (body.id !== (existing?.id ?? email)) fail('This account changed. Reopen the staff list and try again.', 409)
      if (existing) checkRevision(existing, body)
      // Keep a removal record so a built-in local account cannot regain its default access.
      const member = existing || save(staff, undefined, { email, role }, 'Staff member')
      return remove(member)
    }
    default:
      fail('Unknown action.', 404)
  }
}
