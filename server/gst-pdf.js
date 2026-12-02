import { gstDisplaySections, gstQuantities, inrInWords } from '../shared/gst.js'
import { documentType, invoiceBalanceDue } from '../shared/invoice.js'
import { templateAccent } from '../shared/branding.js'
import { drawLogo } from './branding.js'

const currency = value => value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const ink = '#24283b'
const lineColor = '#dce1ed'

export function drawGstInvoice(doc, invoice, brand) {
  const { gst } = invoice
  const accent = templateAccent(brand)
  const left = 36
  const width = doc.page.width - left * 2
  const bottom = doc.page.height - 39
  let y = 36

  function header(continued = false) {
    doc.rect(0, 0, doc.page.width, 7).fill(accent)
    const logoHeight = continued ? 0 : drawLogo(doc, brand.logo, left, 33, invoice.logoScale)
    let supplierEnd = 33 + logoHeight
    const headerName = brand.headerName || (!invoice.brandingMode && !logoHeight ? gst.supplierName : '')
    if (headerName) {
      doc.fillColor(accent).font('Helvetica-Bold').fontSize(continued ? 12 : 16)
        .text(headerName, left, 35, { width: width * 0.58 })
      supplierEnd = doc.y
    }
    doc.fillColor(accent).font('Helvetica-Bold').fontSize(continued ? 13 : 20)
      .text(documentType(invoice) === 'bill' ? 'TAX BILL' : 'TAX INVOICE', left + width - 172, 32, { width: 172, align: 'right' })
    doc.fillColor(ink).font('Helvetica').fontSize(9).text(invoice.number, left + width - 172, doc.y + 5, { width: 172, align: 'right' })
    y = Math.max(supplierEnd, doc.y, 64) + 13
  }

  function reserve(height) {
    if (y + height <= bottom) return false
    doc.addPage()
    header(true)
    return true
  }

  function infoRow(sections) {
    const gutter = 9
    const size = (width - gutter * (sections.length - 1)) / sections.length
    const blocks = sections.map(({ title, entries }) => {
      const value = entries.length ? entries.map(([label, value]) => label + ': ' + value).join('\n') : '-'
      const height = 35 + doc.font('Helvetica').fontSize(8.5).heightOfString(value, { width: size - 18, lineGap: 2 })
      return { title, value, height }
    })
    const height = Math.max(...blocks.map(block => block.height))
    if (height > bottom - 125 && sections.length > 1) {
      for (const section of sections) infoRow([section])
      return
    }
    reserve(height)
    blocks.forEach(({ title, value }, index) => {
      const x = left + index * (size + gutter)
      doc.roundedRect(x, y, size, height, 4).strokeColor(lineColor).stroke()
      doc.fillColor(accent).font('Helvetica-Bold').fontSize(9).text(title, x + 9, y + 8, { width: size - 18 })
      doc.fillColor(ink).font('Helvetica').fontSize(8.5).text(value, x + 9, y + 22, { width: size - 18, lineGap: 2 })
    })
    y += height + 9
  }

  const [supplier, buyer, shipping, references, dispatch, transport, bank] = gstDisplaySections(gst, invoice.customer)
  const columns = [
    { label: '#', width: 20 }, { label: 'Description of goods / services', width: 119 },
    { label: 'HSN / SAC', width: 43 }, { label: 'Part No.', width: 42 },
    { label: 'Shipped', width: 38 }, { label: 'Billed', width: 37 },
    { label: 'Rate incl. tax', width: 54 }, { label: 'Rate excl. tax', width: 55 },
    { label: 'Disc. %', width: 31 }, { label: 'GST %', width: 29 },
    { label: 'Taxable amt', width: width - 468 }
  ]

  function tableHeader() {
    doc.rect(left, y, width, 23).fill(accent)
    let x = left
    for (const column of columns) {
      doc.fillColor('white').font('Helvetica-Bold').fontSize(7).text(column.label, x + 3, y + 7, { width: column.width - 5 })
      x += column.width
    }
    y += 23
  }

  function tableRow(values, index) {
    doc.font('Helvetica').fontSize(8)
    const height = Math.max(26, ...values.map((value, i) => doc.heightOfString(value, { width: columns[i].width - 6 }) + 11))
    if (reserve(height)) tableHeader()
    if (index % 2 === 0) doc.rect(left, y, width, height).fill('#f4f6fb')
    let x = left
    values.forEach((value, i) => {
      const size = columns[i].width
      doc.fillColor(ink).font(i === 10 ? 'Helvetica-Bold' : 'Helvetica').fontSize(8).text(value, x + 3, y + 6, { width: size - 6, align: i >= 6 ? 'right' : 'left' })
      x += size
    })
    y += height
    doc.moveTo(left, y).lineTo(left + width, y).strokeColor(lineColor).stroke()
  }

  header()
  infoRow([{ ...supplier, title: 'Bill From (Supplier)' }, { ...buyer, title: 'Bill To (Buyer)' }])
  infoRow([{ title: references.title, entries: [
    ['Invoice No.', invoice.number], ['Dated', invoice.date], ['Due date', invoice.dueDate],
    ['Reverse charge', gst.reverseCharge ? 'Yes' : 'No'], ...references.entries
  ] }, shipping.entries.length ? shipping : { ...shipping, entries: [['Delivery address', 'Same as billing']] }])

  reserve(60)
  tableHeader()
  invoice.lines.forEach((item, index) => tableRow([
    String(index + 1), [item.name, item.description].filter(Boolean).join('\n'), item.hsn, item.partNumber || '-',
    item.shipped + ' ' + item.unit, item.quantity + ' ' + item.unit, currency(item.rateInclusive), currency(item.price),
    item.discount + '%', item.gstRate + '%', currency(item.total)
  ], index))
  y += 13
  const balance = invoiceBalanceDue(invoice.total, invoice.paid)
  infoRow([
    { title: 'Amounts in words', entries: [['Amount chargeable', inrInWords(invoice.total)], ['Tax amount', inrInWords(gst.tax)], ...gstQuantities(invoice.lines)] },
    { title: 'Invoice totals (INR)', entries: [
      ['Taxable value', currency(gst.taxable)], ...gst.taxes.map(tax => [tax.label, currency(tax.amount)]),
      ...(gst.reverseCharge ? [['Tax payable by', 'Recipient']] : []),
      ['Round off', currency(gst.roundOff)], ['Total', currency(invoice.total)],
      ...(balance === null ? [] : [['Balance Due', currency(balance)]])
    ] }
  ])

  const headings = ['GST rate', 'Taxable value', ...gst.taxes.map(tax => tax.label), 'Total tax']
  const taxWidth = width / headings.length
  function taxRow(values, title = false) {
    if (title) doc.rect(left, y, width, 19).fill('#eef1fa')
    values.forEach((value, i) => {
      doc.fillColor(title ? accent : ink).font(title ? 'Helvetica-Bold' : 'Helvetica').fontSize(8)
        .text(value, left + i * taxWidth + 5, y + 5, { width: taxWidth - 10, align: i ? 'right' : 'left' })
    })
    y += 19
    doc.moveTo(left, y).lineTo(left + width, y).strokeColor(lineColor).stroke()
  }
  reserve(62)
  taxRow(headings, true)
  for (const group of gst.breakdown) {
    if (reserve(38)) taxRow(headings, true)
    taxRow([group.rate + '%', currency(group.taxable), ...group.amounts.map(currency), currency(group.amounts.reduce((sum, value) => sum + value, 0))])
  }
  y += 12
  if (dispatch.entries.length) infoRow([dispatch])
  if (transport.entries.length) infoRow([transport])
  const signatures = { title: 'Signatures', entries: [['Customer', '___________________'], ['Authorised signatory', gst.signatory || '___________________']] }
  const terms = bank.entries.filter(([label]) => label !== 'Authorised signatory')
  if (terms.length) infoRow([{ ...bank, entries: terms }])
  if (invoice.notes) infoRow([{ title: 'Invoice notes', entries: [['Notes', invoice.notes]] }])
  infoRow([signatures])
}
