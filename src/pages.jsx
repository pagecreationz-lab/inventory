import React, { useEffect, useState } from 'react'
import { ArrowDownToLine, Box, Boxes, CircleAlert, ClipboardList, CreditCard, FileText, Laptop, Layers3, Monitor, MoreHorizontal, Package, Pencil, Plus, Search, Tag, Trash2, TrendingUp, Upload, Wallet } from 'lucide-react'
import { documentStyle, documentType, documentTypes } from '../shared/invoice'
import { adminInventory, inventoryScope, sharedInventory } from '../shared/inventory'
import { staffRole } from '../shared/staff'

export const money = (value, options = {}) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0, ...options }).format(value)
export const compact = value => money(value, { notation: 'compact', maximumFractionDigits: 1 })
export const rounded = value => Math.round((value + Number.EPSILON) * 100) / 100
export const net = asset => rounded(asset.price * (1 - asset.discount / 100))
export const gap = invoice => rounded(invoice.total - invoice.paid)
const revenue = invoice => invoice.gst?.taxable ?? invoice.tax?.subtotal ?? invoice.total
const chargedGst = invoice => invoice.gst?.reverseCharge ? 0 : invoice.gst?.tax ?? 0
export const dateLabel = value => value ? new Date(value.length === 10 ? value + 'T00:00:00' : value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
export const initials = name => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()

const palette = ['var(--accent-strong)', 'color-mix(in srgb, var(--brand-accent) 76%, white)', 'color-mix(in srgb, var(--brand-accent) 53%, white)', 'color-mix(in srgb, var(--brand-accent) 27%, white)', '#638cc4', '#947bb7', '#d5a55f']

export function ProductIcon({ category }) {
  const [Icon, color] = { laptops: [Laptop, 'sage'], computers: [Monitor, 'blue'], licenses: [Layers3, 'purple'], accessories: [Box, 'amber'] }[category] || [Package, 'sage']
  return <span className={'product-icon ' + color}><Icon size={19} strokeWidth={1.65} /></span>
}

export function stockStatus(asset) {
  if (!asset.stock) return 'Out of stock'
  return asset.stock <= asset.threshold ? 'Low stock' : 'In stock'
}

export function Badge({ text }) {
  const type = ['In stock', 'Paid', 'Sent', 'Super admin'].includes(text) ? 'good' :
    ['Low stock', 'Partial', 'Sending'].includes(text) ? 'warn' :
      ['Out of stock', 'Overdue', 'Failed'].includes(text) ? 'bad' : 'neutral'
  return <span className={'badge ' + type}><i />{text}</span>
}

export function Table({ columns, rows, empty = 'No records found.', label }) {
  if (!rows.length) return <div className="empty-state"><Package size={27} /><strong>{empty}</strong></div>
  return <div className="table-scroll"><table aria-label={label}><thead><tr>{columns.map((name, index) => <th key={index} scope="col">{name || <span className="sr-only">Actions</span>}</th>)}</tr></thead><tbody>{rows.map(({ id, cells }) => <tr key={id}>{cells.map((item, index) => <td key={index}>{item}</td>)}</tr>)}</tbody></table></div>
}

function PageHead({ title, description, children }) {
  return <div className="page-head"><div><h1>{title}</h1><p>{description}</p></div><div className="head-actions">{children}</div></div>
}

function Button({ children, onClick, variant = 'secondary' }) {
  return <button className={'button ' + variant} onClick={onClick}>{children}</button>
}

function CardTop({ title, subtitle, children }) {
  return <div className="card-top"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{children}</div>
}

function Metric({ icon: Icon, color, title, value, note }) {
  return <article className="card metric"><div className="metric-top"><span className={'metric-icon ' + color}><Icon size={19} /></span><span>{title}</span></div><strong title={String(value)}>{value}</strong><small>{note}</small></article>
}

export function Dashboard({ data, navigate, show }) {
  const { invoices } = data
  const assets = data.assets.filter(asset => inventoryScope(asset) === sharedInventory)
  const categories = data.categories.filter(category => inventoryScope(category) === sharedInventory)
  const low = assets.filter(asset => asset.stock <= asset.threshold).length
  const units = assets.reduce((sum, asset) => sum + asset.stock, 0)
  const value = assets.reduce((sum, asset) => sum + asset.cost * asset.stock, 0)
  const month = new Date()
  const current = month.getFullYear() + '-' + String(month.getMonth() + 1).padStart(2, '0')
  const monthly = invoices.filter(invoice => invoice.date.slice(0, 7) === current)
  const sales = monthly.reduce((sum, invoice) => sum + revenue(invoice), 0)
  const outstanding = invoices.reduce((sum, invoice) => sum + gap(invoice), 0)
  return <>
    <PageHead title="Dashboard" description="Here’s what’s happening across your inventory today.">
      <Button onClick={() => show('invoice')}><FileText size={17} /> New invoice</Button>
      <Button variant="primary" onClick={() => show('asset')}><Plus size={19} /> Add asset</Button>
    </PageHead>
    <section className="hero">
      <div className="hero-copy"><span className="hero-tag"><Boxes size={15} /> INVENTORY OVERVIEW</span>
        <h2>Stock health at a glance</h2><p>{low ? low + (low === 1 ? ' product needs' : ' products need') + ' restocking attention.' : 'All products are above their stock thresholds.'}</p>
        <button onClick={() => navigate('assets', 'alerts')} className="button hero-button"><CircleAlert size={16} /> View stock alerts</button>
      </div>
      <div className="hero-art" aria-hidden="true"><div className="art-grid" /><div className="art-glow" /><div className="crate crate-small"><i /><i /><i /><b /></div><div className="crate crate-large"><i /><i /><i /><b /></div><div className="crate crate-top"><i /><i /><i /><b /></div><span className="art-spark spark-one">+</span><span className="art-spark spark-two">+</span><span className="art-spark spark-three">+</span></div>
    </section>
    <div className="metric-grid">
      <Metric icon={Package} color="sage" title="Total products" value={assets.length.toLocaleString('en-IN')} note={units.toLocaleString('en-IN') + ' units across ' + categories.length + ' categories'} />
      <Metric icon={Wallet} color="blue" title="Inventory value" value={money(value)} note="Based on stock at purchase cost" />
      <Metric icon={TrendingUp} color="purple" title="Monthly sales" value={money(sales)} note={monthly.length + (monthly.length === 1 ? ' invoice' : ' invoices') + ' this month'} />
      <Metric icon={CreditCard} color="amber" title="Outstanding" value={money(outstanding)} note={invoices.filter(invoice => gap(invoice) > 0).length + ' invoices with a balance'} />
    </div>
    <div className="chart-grid">
      <SalesChart invoices={invoices} />
      <section className="card category-chart"><CardTop title="Stock by category" subtitle="Distribution of available units" />
        <CategoryChart assets={assets} categories={categories} />
      </section>
    </div>
    <section className="card dashboard-assets"><CardTop title="Inventory snapshot" subtitle="Stock levels and selling prices at a glance"><Button onClick={() => navigate('assets')}>View all assets</Button></CardTop>
      <AssetTable data={data} assets={assets.slice(0, 5)} show={show} simple />
    </section>
  </>
}

function SalesChart({ invoices }) {
  const [period, setPeriod] = useState(6)
  const now = new Date()
  const months = Array.from({ length: period }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - period + index + 1, 1)
    const key = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')
    const records = invoices.filter(invoice => invoice.date.slice(0, 7) === key)
    return { key, label: date.toLocaleString('en-IN', { month: 'short' }), sales: records.reduce((sum, item) => sum + revenue(item), 0), cost: records.reduce((sum, item) => sum + item.cost, 0) }
  })
  const maximum = Math.max(1, ...months.flatMap(month => [month.sales, month.cost]))
  const unit = 10 ** Math.floor(Math.log10(maximum))
  const step = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5].map(factor => unit * factor).find(size => maximum <= size * 4)
  const ceiling = step * 4
  return <section className="card sales-chart">
    <CardTop title="Sales performance" subtitle="Sales excluding tax and cost of goods"><select aria-label="Sales period" className="compact-select" value={period} onChange={event => setPeriod(Number(event.target.value))}><option value="6">Last 6 months</option><option value="3">Last 3 months</option><option value="12">Last 12 months</option></select></CardTop>
    <div className="chart-key"><span><i /> Sales</span><span><i /> Cost of goods</span></div>
    <div className="plot" aria-label="Monthly sales bar chart">
      <div className="axis-labels">{[4, 3, 2, 1, 0].map(tick => <span key={tick}>{compact(tick * step)}</span>)}</div>
      <div className="plot-body">
        <div className="chart-lines">{[0, 1, 2, 3, 4].map(line => <i key={line} />)}</div>
        <div className="bar-groups">{months.map(month => <div className="bar-group" key={month.key} tabIndex={0} aria-label={month.label + ', sales ' + money(month.sales) + ', cost ' + money(month.cost)}>
          <div className="bars"><span style={{ height: (month.sales / ceiling) * 100 + '%' }} /><span style={{ height: (month.cost / ceiling) * 100 + '%' }} /></div>
          <span className="bar-month">{month.label}</span><span className="bar-tooltip">{month.label} · Sales {compact(month.sales)}<br />Cost {compact(month.cost)}</span>
        </div>)}</div>
      </div>
    </div>
  </section>
}

function CategoryChart({ assets, categories }) {
  const all = categories.map((category, index) => ({ name: category.name, color: palette[index % palette.length], units: assets.filter(asset => asset.category === category.id).reduce((sum, asset) => sum + asset.stock, 0) })).sort((a, b) => b.units - a.units)
  const groups = all.length > 5 ? [...all.slice(0, 4), { name: 'Other', color: '#dce6e1', units: all.slice(4).reduce((sum, category) => sum + category.units, 0) }] : all
  const total = groups.reduce((sum, group) => sum + group.units, 0)
  let start = 0
  const segments = total ? groups.filter(group => group.units).map(group => {
    const end = start + group.units / total * 100
    const segment = group.color + ' ' + start + '% ' + end + '%'
    start = end
    return segment
  }) : ['#edf2ef 0% 100%']
  return <div className="category-content"><div className="donut" style={{ background: 'conic-gradient(' + segments.join(',') + ')' }}><div><strong>{total.toLocaleString('en-IN')}</strong><small>Total units</small></div></div>
    <div className="category-key">{groups.length ? groups.map(group => <div key={group.name}><i style={{ background: group.color }} /><span>{group.name}</span><strong>{total ? Math.round(group.units / total * 100) : 0}%</strong></div>) : <p>No categories yet.</p>}</div>
  </div>
}

function AssetTable({ data, assets, show, simple }) {
  const columns = ['Product', 'Category', 'In stock', ...(simple ? [] : ['Purchase price']), 'Selling price', ...(simple ? [] : ['Discount', 'Margin']), 'Status', '']
  return <Table label="Assets" columns={columns} empty="No assets match your selection." rows={assets.map(asset => ({
    id: asset.id, cells: [
      <button className="product-cell text-button" onClick={() => show('assetInfo', asset)}><ProductIcon category={asset.category} /><span><strong>{asset.name}</strong><small>{asset.sku}</small></span></button>,
      data.categories.find(category => category.id === asset.category)?.name || '—', asset.stock,
      ...(simple ? [] : [money(asset.cost)]), money(asset.price),
      ...(simple ? [] : [asset.discount + '%', net(asset) ? ((net(asset) - asset.cost) / net(asset) * 100).toFixed(1) + '%' : '—']),
      <Badge text={stockStatus(asset)} />,
      simple ? <button className="icon-button" aria-label={'View ' + asset.name} onClick={() => show('assetInfo', asset)}><MoreHorizontal size={18} /></button>
        : <RecordActions kind="asset" item={asset} show={show} />
    ]
  }))} />
}

function RecordActions({ kind, item, show }) {
  const name = item.name || item.number
  const noun = kind === 'invoice' ? documentStyle(item).label.toLowerCase() : kind
  const label = name ? noun + ' ' + name : noun
  return <span className="row-actions">
    <button className="icon-button" aria-label={'Edit ' + label} title={'Edit ' + label} onClick={() => show(kind === 'payment' ? 'payment-edit' : kind, item)}><Pencil size={16} /></button>
    <button className="icon-button icon-delete" aria-label={'Delete ' + label} title={'Delete ' + label} onClick={() => show(kind + '-delete', item)}><Trash2 size={16} /></button>
  </span>
}

const includes = (query, ...values) => values.some(value => String(value ?? '').toLowerCase().includes(query.trim().toLowerCase()))

function FilterSearch({ query, setQuery, placeholder }) {
  return <label className="filter-search"><Search size={16} /><input aria-label={placeholder} placeholder={placeholder} value={query} onChange={event => setQuery(event.target.value)} /></label>
}

function Tabs({ options, active, onChange }) {
  return <div className="tabs" aria-label="Views">{options.map(option => <button key={option} aria-pressed={active === option} className={active === option ? 'selected' : ''} onClick={() => onChange(option)}>{option}</button>)}</div>
}

function ImportButton({ kind, show, scope }) {
  return <Button onClick={() => show('import', { kind }, scope)}><Upload size={17} /> Import CSV</Button>
}

function StaffList({ role, staff, actor, show }) {
  const title = role === 'Manager' ? 'Managers' : 'Super admins'
  const visible = staff.filter(member => member.email !== actor.email && staffRole(member) === role)
  const members = actor.role === role ? [{ ...actor, id: actor.email }, ...visible] : visible
  const rows = members.map(member => {
    const own = member.email === actor.email
    return {
      id: member.id,
      cells: [
        member.email + (own ? ' (you)' : ''),
        <Badge text={staffRole(member)} />,
        member.role === 'Disabled' ? 'Disabled' : 'Active',
        actor.role === 'Super admin' && !own && !member.protected
          ? <span className="row-actions">
              <button type="button" className="link-button" onClick={() => show('staff', member)}>Edit role</button>
              <button type="button" className="icon-button icon-delete" aria-label={'Delete ' + member.email} title={'Delete ' + member.email} onClick={() => show('staff-delete', member)}><Trash2 size={16} /></button>
            </span> : ''
      ]
    }
  })
  return <section className="card"><CardTop title={title} /><Table label={title} columns={['Email', 'Role', 'Status', '']} empty={role === 'Manager' ? 'No managers found.' : 'No super admins found.'} rows={rows} /></section>
}

export function WorkspacePage({ route, data, filter, show, trackActivity }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [stock, setStock] = useState(filter)
  const [tab, setTab] = useState({ assets: 'Products', categories: 'Categories', users: 'Customers', collections: 'Receivables' }[route] || '')
  const [invoiceState, setInvoiceState] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const { invoices, staff, actor, payments, emails } = data
  const admin = actor.role === 'Super admin'
  const scope = admin && ['Super admin Products', 'Super admin Stock movements', 'Super admin Categories', 'Super admin Users'].includes(tab)
    ? adminInventory : sharedInventory
  const assets = data.assets.filter(record => inventoryScope(record) === scope)
  const categories = data.categories.filter(record => inventoryScope(record) === scope)
  const customers = data.customers.filter(record => inventoryScope(record) === scope)
  if (route === 'assets') {
    const filtered = assets.filter(asset => includes(query, asset.name, asset.sku) && (!category || category === asset.category) && (!stock || (stock === 'alerts' ? asset.stock <= asset.threshold : stockStatus(asset) === stock)))
    return <><PageHead title="Assets" description="Manage stock, purchase costs, selling prices, discounts and margins."><ImportButton kind="asset" show={show} scope={scope} /><Button onClick={() => show('purchase', undefined, scope)}><ClipboardList size={17} /> Record purchase</Button><Button variant="primary" onClick={() => show('asset', undefined, scope)}><Plus size={18} /> Add asset</Button></PageHead>
      <Tabs options={['Products', 'Stock movements', ...(admin ? ['Super admin Products', 'Super admin Stock movements'] : [])]} active={tab} onChange={next => { setCategory(''); setTab(next) }} />
      <section className="card table-card">{!tab.endsWith('movements') ? <>
        <div className="filters"><FilterSearch query={query} setQuery={setQuery} placeholder="Search products or SKU" /><select aria-label="Category" value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select aria-label="Stock status" value={stock} onChange={event => setStock(event.target.value)}><option value="">All stock statuses</option><option value="alerts">Stock alerts</option>{['In stock', 'Low stock', 'Out of stock'].map(item => <option key={item}>{item}</option>)}</select><span className="filter-count">{filtered.length} products</span></div>
        <AssetTable data={data} assets={filtered} show={show} /></> :
        <><CardTop title="Stock movements" subtitle="Purchase receipts, sales, and invoice reversals" /><Table columns={['Date', 'Product', 'Type', 'Quantity', 'Unit cost', 'Invoice']} rows={sorted(data.movements.filter(item => inventoryScope(item) === scope)).map(item => ({ id: item.id, cells: [dateLabel(item.date), item.assetName || '—', item.type, (item.type === 'Sale' ? '−' : '+') + item.quantity, money(item.unitCost), item.invoiceNumber || '—'] }))} /></>}
      </section></>
  }

  if (route === 'categories') return <><PageHead title="Categories" description="Organize products and see stock levels by category."><ImportButton kind="category" show={show} scope={scope} /><Button variant="primary" onClick={() => show('category', undefined, scope)}><Plus size={18} /> Add category</Button></PageHead>
    {admin && <Tabs options={['Categories', 'Super admin Categories']} active={tab} onChange={setTab} />}
    {!categories.length ? <section className="card empty-state"><Tag size={25} /><strong>Add a category to organize your assets.</strong></section> : <div className="category-cards">{categories.map(item => {
      const products = assets.filter(asset => asset.category === item.id)
      return <article className="card category-card" key={item.id}><div><ProductIcon category={item.id} /><RecordActions kind="category" item={item} show={show} /></div><h2>{item.name}</h2><p>{item.description || 'No description'}</p><div className="category-totals"><span><strong>{products.length}</strong> products</span><span><strong>{products.reduce((sum, asset) => sum + asset.stock, 0)}</strong> units</span></div></article>
    })}</div>}</>

  if (route === 'users') {
    const selectedRole = tab === 'Manager portal' ? 'Manager' : tab === 'Super admin' && admin ? 'Super admin' : null
    const customerTab = tab === 'Customers' || (admin && tab === 'Super admin Users')
    return <><PageHead title="Users" description="Manage customer contacts and workspace access.">
    {customerTab && <><ImportButton kind="customer" show={show} scope={scope} /><Button variant="primary" onClick={() => show('customer', undefined, scope)}><Plus size={18} /> Add customer</Button></>}
    {selectedRole && admin && <Button variant="primary" onClick={() => show('staff', { role: selectedRole })}><Plus size={18} /> Add role</Button>}
  </PageHead><Tabs options={['Customers', ...(admin ? ['Super admin Users'] : []), 'Manager portal', ...(admin ? ['Super admin'] : [])]} active={tab} onChange={setTab} />
    {customerTab && <section className="card"><div className="filters"><FilterSearch query={query} setQuery={setQuery} placeholder="Search customers" /></div><Table columns={['Customer', 'Company', 'Email', 'Address', 'Invoices', 'Outstanding', '']} rows={customers.filter(customer => includes(query, customer.name, customer.company, customer.email, customer.address)).map(customer => {
      const related = invoices.filter(invoice => invoice.customer.id === customer.id)
      return { id: customer.id, cells: [<button className="text-button customer-cell" onClick={() => show('customer', customer)}><span className="avatar">{initials(customer.name)}</span><strong>{customer.name}</strong></button>, customer.company || '—', customer.email || '—', <span className="contact-address">{customer.address || '—'}</span>, related.length, money(related.reduce((sum, invoice) => sum + gap(invoice), 0)), <RecordActions kind="customer" item={customer} show={show} />] }
    })} /></section>}
    {selectedRole && <StaffList role={selectedRole} staff={staff} actor={actor} show={show} />}
    </>
  }

  if (route === 'invoices') {
    const filtered = sorted([...invoices, ...(data.documents || [])]).filter(invoice => includes(query, invoice.number, invoice.customer.name, invoice.customer.company) && (!invoiceState || invoiceState === invoice.status) && (!typeFilter || typeFilter === documentType(invoice)))
    return <><PageHead title="Invoices" description="Create invoices, estimates, quotes, bills, receipts and purchase orders."><ImportButton kind="invoice" show={show} /><Button variant="primary" onClick={() => show('invoice')}><Plus size={18} /> New Invoice</Button></PageHead>
      <section className="card"><div className="filters"><FilterSearch query={query} setQuery={setQuery} placeholder="Search documents or contacts" /><select aria-label="Filter document type" value={typeFilter} onChange={event => setTypeFilter(event.target.value)}><option value="">All document types</option>{Object.entries(documentTypes).map(([id, type]) => <option key={id} value={id}>{type.label}</option>)}</select><select aria-label="Document status" value={invoiceState} onChange={event => setInvoiceState(event.target.value)}><option value="">All statuses</option>{['Unsent', 'Sent', 'Issued', 'Partial', 'Overdue', 'Paid'].map(item => <option key={item}>{item}</option>)}</select></div>
        <InvoiceTable invoices={filtered} show={show} admin={admin} />
      </section></>
  }

  if (route === 'collections') {
    const overdue = invoices.filter(invoice => invoice.status === 'Overdue')
    return <><PageHead title="Invoice Collections" description="Email invoices, record payments and reconcile customer balances." />
      <div className="metric-grid three"><Metric icon={CreditCard} color="sage" title="Total collected" value={money(payments.reduce((sum, item) => sum + item.amount, 0))} note={payments.length + ' recorded payments'} /><Metric icon={Wallet} color="blue" title="Outstanding" value={money(invoices.reduce((sum, item) => sum + gap(item), 0))} note="Open invoice balances" /><Metric icon={CircleAlert} color="amber" title="Overdue" value={money(overdue.reduce((sum, item) => sum + gap(item), 0))} note={overdue.length + ' past due invoices'} /></div>
      <Tabs options={['Receivables', 'Payment history', 'Email history']} active={tab} onChange={setTab} />
      <section className="card">{tab === 'Receivables' && <><div className="filters"><FilterSearch query={query} setQuery={setQuery} placeholder="Search invoices or customers" /></div><InvoiceTable show={show} collections admin={admin} customers={data.customers} invoices={sorted(invoices).filter(invoice => includes(query, invoice.number, invoice.customer.name, invoice.customer.company, data.customers.find(customer => customer.id === invoice.customer.id)?.email))} /></>}
        {tab === 'Payment history' && <Table label="Payment history" columns={['Date', 'Invoice', 'Customer', 'Method', 'Amount', '']} rows={sorted(payments).map(item => {
          const invoice = invoices.find(invoice => invoice.id === item.invoiceId)
          return { id: item.id, cells: [dateLabel(item.date), invoice ? <button className="link-button" onClick={() => show('invoiceInfo', invoice)}>{invoice.number}</button> : '—', invoice?.customer.name || '—', item.method, money(item.amount), invoice && <RecordActions kind="payment" item={item} show={show} />] }
        })} />}
        {tab === 'Email history' && <Table columns={['Date', 'Invoice', 'Recipient', 'Status']} empty="No invoice emails have been recorded." rows={emails.map(item => {
          const invoice = invoices.find(invoice => invoice.id === item.invoiceId)
          return { id: item.id, cells: [dateLabel(item.at), invoice ? <button className="link-button" onClick={() => show('invoiceInfo', invoice)}>{item.invoiceNumber || invoice.number}</button> : item.invoiceNumber || '—', item.recipient, <Badge text={item.status} />] }
        })} />}
      </section></>
  }
  return <Reports data={data} trackActivity={trackActivity} />
}

const activityTimestamp = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Kolkata'
})

export function ActivityPage({ load }) {
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let active = true
    setResult(null)
    setError('')
    load(page).then(data => { if (active) setResult(data) })
      .catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [load, page, reload])
  return <>
    <PageHead title="Activity logs" description="Review staff activity and workspace changes.">
      <Button onClick={() => { setPage(1); setReload(value => value + 1) }}>Refresh</Button>
    </PageHead>
    <section className="card">
      {error ? <p className="filters error" role="alert">{error}</p> : result ? <>
        <Table label="Activity logs" columns={['Time (IST)', 'Account', 'Role', 'Activity', 'Record']}
          empty="No activity has been recorded." rows={result.events.map(event => ({
            id: event.id, cells: [activityTimestamp.format(new Date(event.at)), event.email, event.role, event.action, event.target || '—']
          }))} />
        {(page > 1 || result.hasMore) && <div className="filters">
          {page > 1 && <Button onClick={() => setPage(page - 1)}>Previous</Button>}
          <span>Page {page}</span>
          {result.hasMore && <Button onClick={() => setPage(page + 1)}>Next</Button>}
        </div>}
      </> : <p className="filters" role="status">Loading activity…</p>}
    </section>
  </>
}

const sorted = items => [...items].sort((a, b) => b.date.localeCompare(a.date))

function InvoiceTable({ invoices, show, collections, customers, admin }) {
  return <Table label={collections ? 'Receivables' : 'Documents'} columns={[collections ? 'Invoice or bill' : 'Document', 'Type', collections ? 'Customer' : 'Contact', collections ? 'Due date' : 'Issued', ...(collections ? [] : ['Template']), 'Total', ...(collections ? ['Balance'] : []), 'Status', '']} rows={invoices.map(invoice => ({
    id: invoice.id, cells: [
      <div className="stack"><button className="link-button" onClick={() => show('invoiceInfo', invoice)}>{invoice.number}</button>{admin && invoice.createdByRole !== 'Manager' && <small>Super admin only</small>}</div>,
      documentStyle(invoice).label,
      <div className="stack"><strong>{invoice.customer.company || invoice.customer.name}</strong><small>{collections ? customers.find(customer => customer.id === invoice.customer.id)?.email || 'No email' : invoice.customer.name}</small></div>,
      dateLabel(collections ? invoice.dueDate : invoice.date), ...(collections ? [] : [invoice.template]), money(invoice.total), ...(collections ? [money(gap(invoice))] : []), <Badge text={invoice.status} />,
      <div className="row-actions">{collections && gap(invoice) > 0 && <button className="link-button" onClick={() => show('payment', invoice)}>Record payment</button>}<RecordActions kind="invoice" item={invoice} show={show} /></div>
    ]
  }))} />
}

function Reports({ data, trackActivity }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const invalid = Boolean(from && to && from > to)
  const inRange = entry => !invalid && (!from || entry.date >= from) && (!to || entry.date <= to)
  const invoices = sorted(data.invoices.filter(inRange))
  const sales = invoices.reduce((sum, invoice) => sum + revenue(invoice), 0)
  const profit = invoices.reduce((sum, invoice) => sum + revenue(invoice) - invoice.cost, 0)
  const payments = data.payments.filter(inRange).reduce((sum, entry) => sum + entry.amount, 0)
  const purchases = data.movements.filter(entry => inRange(entry) && entry.type === 'Purchase').reduce((sum, entry) => sum + entry.quantity * entry.unitCost, 0)
  function exportReport() {
    const quote = value => {
      const string = String(value)
      return '"' + (/^\s*[=+@-]|^[\t\r\n]/.test(string) && typeof value === 'string' ? "'" : '') + string.replaceAll('"', '""') + '"'
    }
    const rows = [['Invoice', 'Date', 'Customer', 'Sales excluding tax (INR)', 'GST charged (INR)', 'Other tax (INR)', 'Cost (INR)', 'Gross profit (INR)', 'Balance (INR)'], ...invoices.map(invoice => [invoice.number, invoice.date, invoice.customer.name, revenue(invoice), chargedGst(invoice), invoice.tax?.amount ?? 0, invoice.cost, rounded(revenue(invoice) - invoice.cost), gap(invoice)])]
    const url = URL.createObjectURL(new Blob(['\uFEFF', rows.map(row => row.map(quote).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const filename = data.branding.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    Object.assign(document.createElement('a'), { href: url, download: (filename ? filename + '-' : '') + 'sales.csv' }).click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    trackActivity('report-exported')
  }
  return <><PageHead title="Reports" description="Review sales, gross profit, purchase spend and cash collected."><button className="button primary" onClick={exportReport} disabled={invalid}><ArrowDownToLine size={17} /> Export sales CSV</button></PageHead>
    <div className="report-filters"><label>From<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label><label>To<input type="date" value={to} onChange={event => setTo(event.target.value)} /></label>{(from || to) && <Button onClick={() => { setFrom(''); setTo('') }}>Clear dates</Button>}{invalid && <span className="error" role="alert">End date must be on or after start date.</span>}</div>
    <div className="metric-grid"><Metric icon={TrendingUp} color="sage" title="Sales" value={money(sales)} note={invoices.length + ' invoices'} /><Metric icon={Wallet} color="blue" title="Gross profit" value={money(rounded(profit))} note={(sales ? (profit / sales * 100).toFixed(1) : '0') + '% gross margin'} /><Metric icon={Box} color="purple" title="Purchases" value={money(rounded(purchases))} note="Recorded purchase spend" /><Metric icon={CreditCard} color="amber" title="Cash collected" value={money(rounded(payments))} note="By payment date" /></div>
    <section className="card"><CardTop title="Sales detail" subtitle="Invoice-level revenue, cost and gross profit" /><Table columns={['Invoice', 'Date', 'Customer', 'Sales excluding tax', 'GST charged', 'Other tax', 'Cost', 'Gross profit', 'Balance']} rows={invoices.map(item => ({ id: item.id, cells: [<button className="link-button" onClick={() => show('invoiceInfo', item)}>{item.number}</button>, dateLabel(item.date), item.customer.company || item.customer.name, money(revenue(item)), money(chargedGst(item)), money(item.tax?.amount ?? 0), money(item.cost), money(rounded(revenue(item) - item.cost)), money(gap(item))] }))} /></section>
  </>
}
