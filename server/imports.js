import { importFormats, importMaxBytes, importMaxRows } from '../shared/imports.js'
import { gstTemplate } from '../shared/gst.js'
import { inventoryScope, sharedInventory } from '../shared/inventory.js'
import { active, change, fail, newInvoiceScope, requireInventoryScope, templates } from './model.js'

const standardTemplates = new Map(templates.filter(name => name !== gstTemplate).map(name => [name.toLowerCase(), name]))

function parseCsv(csv) {
  const input = csv.replace(/^\uFEFF/, '')
  const fieldPattern = /("[^"]*(?:""[^"]*)*"|[^",\r\n]*)(,|\r\n|\r|\n|$)/y
  const rows = []
  let rowLine = 1
  let line = 1
  let cells = []

  while (true) {
    const match = fieldPattern.exec(input)
    if (!match) fail('Line ' + line + ': check the CSV quoting.')
    const [, field, separator] = match
    cells.push(field.startsWith('"') ? field.slice(1, -1).replaceAll('""', '"') : field)
    line += (field.match(/\r\n|\r|\n/g) || []).length
    if (separator === ',') continue
    if (cells.length > 1 || cells[0].trim()) rows.push({ line: rowLine, cells })
    if (rows.length > importMaxRows + 1) fail('Import up to ' + importMaxRows + ' data rows at a time.')
    if (!separator || fieldPattern.lastIndex === input.length) return rows
    rowLine = ++line
    cells = []
  }
}

function readRows(csv, format) {
  if (typeof csv !== 'string' || Buffer.byteLength(csv) > importMaxBytes) fail('Select a CSV file up to 64 KB.')
  const [header, ...rows] = parseCsv(csv)
  if (!header || !rows.length) fail('Include a header and at least one data row.')
  const keys = header.cells.map(cell => cell.trim().toLowerCase())
  const allowed = [...format.required, ...format.optional]
  if (new Set(keys).size !== keys.length || keys.some(key => !allowed.includes(key))) {
    fail('The CSV has duplicate or unrecognized column names. Use the download template.')
  }
  const missing = format.required.filter(key => !keys.includes(key))
  if (missing.length) fail('Missing required columns: ' + missing.join(', ') + '.')
  return rows.map(({ line, cells }) => {
    if (cells.length !== keys.length) fail('Line ' + line + ': expected ' + keys.length + ' columns.')
    return { line, fields: Object.fromEntries(keys.map((key, index) => [key, cells[index].trim()])) }
  })
}

function onLine(line, operation) {
  try {
    return operation()
  } catch (error) {
    if (error.status >= 400 && error.status < 500) fail('Line ' + line + ': ' + error.message, error.status)
    throw error
  }
}

function importInvoices(state, rows, actor, scope) {
  const byNumber = new Map()
  const assets = new Map(active(state.assets).filter(asset => inventoryScope(asset) === scope).map(asset => [asset.sku, asset]))
  const customers = active(state.customers).filter(customer => inventoryScope(customer) === scope)
  for (const { line, fields } of rows) {
    onLine(line, () => {
      const { invoice_number: number, sku, quantity, unit_price: unitPrice, discount } = fields
      if (!number) fail('Enter an invoice number.')
      const asset = assets.get(sku.toUpperCase())
      if (!asset) fail('Enter an existing asset SKU.')
      const key = number.toUpperCase()
      if (!byNumber.has(key)) byNumber.set(key, { line, number, metadata: {}, lines: [] })
      const invoice = byNumber.get(key)
      for (const column of ['customer_email', 'issue_date', 'due_date', 'template', 'tax_rate', 'notes']) {
        const value = fields[column]
        if (!value) continue
        const normalized = ['customer_email', 'template'].includes(column) ? value.toLowerCase() : value
        if (invoice.metadata[column] && invoice.metadata[column] !== normalized) fail('Use the same ' + column + ' for every item on this invoice.')
        invoice.metadata[column] = normalized
      }
      invoice.lines.push({ assetId: asset.id, quantity, unitPrice: unitPrice || undefined, discount: discount || undefined })
    })
  }
  for (const { line, number, metadata, lines } of byNumber.values()) {
    onLine(line, () => {
      const { customer_email: email, issue_date: date, due_date: dueDate, tax_rate: taxRate, notes } = metadata
      const matches = email ? customers.filter(customer => customer.email?.toLowerCase() === email) : []
      if (matches.length !== 1) fail('Enter an email that matches exactly one existing customer.')
      const template = standardTemplates.get(metadata.template || 'modern')
      if (!template) fail('Select Modern, Classic, or Minimal for CSV import.')
      change(state, 'invoice', { number, customerId: matches[0].id, date, dueDate, template, taxRate, notes, lines, inventoryScope: scope }, actor, { allowInvoiceUnitPrice: true })
    })
  }
  return byNumber.size
}

export function importCsv(state, { kind, csv, inventoryScope: requestedScope }, actor) {
  if (!Object.hasOwn(importFormats, kind)) fail('Select a valid import type.')
  const scope = requireInventoryScope(requestedScope ?? (kind === 'invoice' ? newInvoiceScope(actor) : sharedInventory), actor)
  if (kind === 'invoice' && scope !== newInvoiceScope(actor)) fail('Choose the inventory for this invoice import.')
  const rows = readRows(csv, importFormats[kind])
  if (kind === 'invoice') return { count: importInvoices(state, rows, actor, scope) }
  const categories = active(state.categories).filter(item => inventoryScope(item) === scope)

  for (const { line, fields } of rows) {
    onLine(line, () => {
      if (kind === 'asset') {
        const category = categories.find(item => item.name.toLowerCase() === fields.category.toLowerCase())
        if (!category) fail('Enter an existing category name.')
        const { name, sku, description, purchase_price, selling_price, opening_stock, discount, low_stock_threshold } = fields
        change(state, kind, {
          name, sku, description, category: category.id, inventoryScope: scope, cost: purchase_price, price: selling_price,
          stock: opening_stock || undefined, discount: discount || undefined, threshold: low_stock_threshold || undefined
        }, actor)
        return
      }
      if (kind === 'customer' && fields.email && active(state.customers).some(customer => inventoryScope(customer) === scope && customer.email?.toLowerCase() === fields.email.toLowerCase())) {
        fail('A customer with this email already exists.', 409)
      }
      change(state, kind, { ...fields, inventoryScope: scope }, actor)
    })
  }
  return { count: rows.length }
}
