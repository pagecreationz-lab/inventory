import { randomUUID } from 'node:crypto'
import { documentStyle } from '../shared/invoice.js'
import { importFormats } from '../shared/imports.js'

export function recordActivity(state, actor, action, target = '') {
  (state.activity ??= []).unshift({
    id: randomUUID(), at: new Date().toISOString(),
    email: actor.email, role: actor.role, action, target
  })
}

export function recordChange(state, actor, action, body, result) {
  const kind = action.replace(/-delete$/, '')
  const removed = action !== kind
  const editing = kind === 'payment' ? Boolean(body.paymentId) : Boolean(body.id)
  const verb = removed ? 'Deleted' : editing ? 'Updated' : 'Created'
  if (kind === 'import') {
    recordActivity(state, actor, 'Imported ' + importFormats[body.kind].label, String(result.count) + ' records')
    return
  }
  if (kind === 'branding') {
    recordActivity(state, actor, 'Updated workspace branding')
    return
  }
  const records = { asset: state.assets, category: state.categories, customer: state.customers, invoice: state.invoices, payment: state.payments }
  if (kind === 'purchase') {
    recordActivity(state, actor, 'Recorded purchase', state.assets.find(item => item.id === body.id)?.sku)
    return
  }
  const item = removed ? records[kind]?.find(item => item.id === result.id) : result
  if (!item) return
  const label = kind === 'invoice' ? documentStyle(item).label.toLowerCase() : kind
  const target = kind === 'payment' ? state.invoices.find(invoice => invoice.id === item.invoiceId)?.number : item.number || item.sku || item.name
  recordActivity(state, actor, verb + ' ' + label, target)
}
