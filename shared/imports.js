export const importMaxBytes = 64 * 1024
export const importMaxRows = 200

export const importFormats = {
  category: {
    label: 'categories',
    required: ['name'],
    optional: ['description']
  },
  asset: {
    label: 'assets',
    required: ['name', 'sku', 'category', 'purchase_price', 'selling_price'],
    optional: ['description', 'opening_stock', 'discount', 'low_stock_threshold'],
    instructions: 'Use an existing category name. Import categories first if needed.'
  },
  customer: {
    label: 'customers',
    required: ['name'],
    optional: ['email', 'company', 'address'],
    instructions: 'Include a unique email for each customer you want to reference in an invoice import.'
  },
  invoice: {
    label: 'invoices',
    required: ['invoice_number', 'customer_email', 'issue_date', 'due_date', 'sku', 'quantity'],
    optional: ['template', 'tax_rate', 'unit_price', 'discount', 'notes'],
    instructions: 'Use one row per item. Repeat the invoice number to group items and use existing customer emails and asset SKUs. Use YYYY-MM-DD dates and a Modern, Classic, or Minimal template. A blank unit price uses the current asset price. Importing deducts stock and creates unpaid invoices.'
  }
}
