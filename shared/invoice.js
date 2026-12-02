import { roundMoney } from './gst.js'

export const documentTypes = {
  invoice: { label: 'Invoice', prefix: 'INV', dueLabel: 'Due date' },
  estimate: { label: 'Estimate', prefix: 'EST', dueLabel: 'Valid until' },
  quote: { label: 'Quote', prefix: 'QUO', dueLabel: 'Valid until' },
  bill: { label: 'Bill', prefix: 'BILL', dueLabel: 'Due date' },
  receipt: { label: 'Receipt', prefix: 'RCPT' },
  'purchase-order': { label: 'Purchase Order', prefix: 'PO', dueLabel: 'Expected delivery' }
}

export const documentType = record => record?.type ?? 'invoice'
export const documentStyle = record => documentTypes[documentType(record)]
export const postsSale = record => ['invoice', 'bill'].includes(documentType(record))
export const receiptLine = (invoiceNumber, amount) => ({
  name: 'Payment for ' + invoiceNumber, quantity: 1, price: amount, discount: 0, total: amount
})

export function invoiceTax(lines, rate) {
  const subtotal = roundMoney(lines.reduce((sum, line) => sum + line.total, 0))
  const amount = roundMoney(subtotal * rate / 100)
  return { rate, subtotal, amount, total: roundMoney(subtotal + amount) }
}

export function invoiceFilename(number) {
  return number.replace(/[^a-z0-9._-]/gi, '-') + '.pdf'
}

export function invoiceBalanceDue(total, paid) {
  return paid > 0 ? Math.max(0, roundMoney(total - paid)) : null
}
