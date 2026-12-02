import PDFDocument from 'pdfkit'
import { invoiceBillFrom, invoiceBrand, invoiceStyles, templateAccent } from '../shared/branding.js'
import { gstTemplate } from '../shared/gst.js'
import { documentStyle, documentType, invoiceBalanceDue, postsSale } from '../shared/invoice.js'
import { drawGstInvoice } from './gst-pdf.js'
import { drawLogo } from './branding.js'

const amount = value => 'INR ' + value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function invoicePdf(invoice, workspaceBrand) {
  const brand = invoiceBrand(workspaceBrand, invoice)
  const seller = invoiceBillFrom(brand, invoice)
  const type = documentType(invoice)
  const document = documentStyle(invoice)
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: invoice.template === gstTemplate ? 36 : 48, info: { Title: invoice.number, Author: invoice.gst?.supplierName || seller.name || brand.workspace } })
    const buffers = []
    doc.on('data', data => buffers.push(data))
    doc.on('end', () => resolve(Buffer.concat(buffers)))
    doc.on('error', reject)
    if (invoice.template === gstTemplate) {
      drawGstInvoice(doc, invoice, brand)
      doc.end()
      return
    }
    const style = invoiceStyles[invoice.template]
    const accent = templateAccent(brand)
    const font = style.serif ? 'Times-Roman' : 'Helvetica'
    const bold = style.serif ? 'Times-Bold' : 'Helvetica-Bold'
    const right = { width: 150, align: 'right' }
    if (style.banner) doc.rect(0, 0, 595, 12).fill(accent)
    const logoHeight = drawLogo(doc, brand.logo, 48, 50, invoice.logoScale)
    let brandEnd = 50 + logoHeight
    if (brand.headerName) {
      doc.fillColor(accent).font(bold).fontSize(20).text(brand.headerName, 48, 54, { width: 285 })
      brandEnd = doc.y
    }
    const partyY = Math.max(119, brandEnd + 20)
    doc.fillColor(accent).font(bold)
    const title = document.label.toUpperCase()
    doc.fontSize(type === 'purchase-order' ? 17 : 22).text(title, 371, 54, { ...right, width: 176 })
    doc.font(font).fontSize(11).text(invoice.number, 397, Math.max(82, doc.y + 3), right)
    function billingBlock(label, lines, top) {
      doc.fillColor('#293231').font(bold).fontSize(11).text(label, 48, top, { width: 305 })
      const contents = lines.filter(Boolean).join('\n')
      if (contents) doc.font(font).text(contents, 48, top + 16, { width: 305 })
      return doc.y
    }
    const sellerEnd = billingBlock('BILL FROM', [seller.name, seller.address, seller.email], partyY)
    const customerEnd = billingBlock(type === 'purchase-order' ? 'SUPPLIER' : 'BILL TO',
      [invoice.customer.name, invoice.customer.company, invoice.customer.address, invoice.customer.email], sellerEnd + 14)
    const details = invoice.receipt
      ? ['Payment date  ' + invoice.date, documentStyle({ type: invoice.receipt.sourceType }).label + '  ' + invoice.receipt.invoiceNumber, 'Method  ' + invoice.receipt.method]
      : ['Issued  ' + invoice.date, document.dueLabel + '  ' + invoice.dueDate]
    doc.text(details.join('\n'), 397, partyY + 19, right)
    let y = Math.max(partyY + 70, customerEnd + 20, doc.y + 20)
    function heading() {
      if (style.filledTable) doc.rect(48, y, 499, 25).fill(accent)
      else doc.moveTo(48, y + 25).lineTo(547, y + 25).strokeColor(accent).stroke()
      doc.fillColor(style.filledTable ? 'white' : accent).font(bold).fontSize(10).text('ITEM', 56, y + 8)
      doc.text('QTY', 272, y + 8).text('UNIT PRICE', 321, y + 8).text('DISC.', 415, y + 8)
      doc.text('TOTAL', 449, y + 8, { width: 88, align: 'right' })
      y += 28
    }
    heading()
    for (const line of invoice.lines) {
      doc.font(font).fontSize(10)
      const height = Math.max(29, doc.heightOfString(line.name, { width: 204 }) + 16)
      if (y + height > 745) {
        doc.addPage()
        y = 48
        heading()
      }
      doc.fillColor('#293231').font(font).fontSize(10).text(line.name, 56, y + 7, { width: 204 })
      doc.text(String(line.quantity), 272, y + 7).text(amount(line.price), 321, y + 7)
      doc.text(line.discount + '%', 415, y + 7).text(amount(line.total), 449, y + 7, { width: 88, align: 'right' })
      y += height
      doc.moveTo(48, y).lineTo(547, y).strokeColor('#e0e7e4').stroke()
    }
    const balance = postsSale(invoice) ? invoiceBalanceDue(invoice.total, invoice.paid) : null
    const notesOffset = balance === null ? 46 : 63
    if (y + (invoice.tax ? 34 : 0) + notesOffset > 748) {
      doc.addPage()
      y = 48
    }
    if (invoice.tax) {
      doc.fillColor('#293231').font(font).fontSize(11)
        .text('Subtotal  ' + amount(invoice.tax.subtotal), 280, y + 13, { width: 267, align: 'right' })
        .text('Tax (' + invoice.tax.rate + '%)  ' + amount(invoice.tax.amount), 280, y + 30, { width: 267, align: 'right' })
      y += 34
    }
    doc.fillColor(accent).font(bold).fontSize(14).text((invoice.receipt ? 'Amount Received  ' : 'Total  ') + amount(invoice.total), 280, y + 16, { width: 267, align: 'right' })
    if (balance !== null) doc.fillColor('#293231').font(bold).fontSize(11).text('Balance Due  ' + amount(balance), 280, y + 41, { width: 267, align: 'right' })
    if (invoice.notes) doc.fillColor('#293231').font(font).fontSize(11).text(invoice.notes, 48, y + notesOffset, { width: 499 })
    doc.end()
  })
}
