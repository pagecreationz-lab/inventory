import React, { useEffect, useId, useRef, useState } from 'react'
import { ArrowDownToLine, ChevronRight, CreditCard, FileText, Mail, Package, Plus, Search, Trash2, Upload, X } from 'lucide-react'
import { Badge, ProductIcon, Table, dateLabel, gap, money, net, rounded, stockStatus } from './pages'
import { defaultBrand, fitLogo, invoiceBillFrom, invoiceBrand, invoiceBrandModes, invoiceBrandNameMax, invoiceStyles, logoMaxBytes, minimumLogoScale, readableAccent, templateAccent, visibleBrandName } from '../shared/branding'
import { gstAmounts, gstDisplaySections, gstQuantities, gstSections, gstTemplate, inrInWords } from '../shared/gst'
import { documentStyle, documentType, documentTypes, invoiceBalanceDue, invoiceFilename, invoiceTax, postsSale, receiptLine } from '../shared/invoice'
import { importFormats, importMaxBytes, importMaxRows } from '../shared/imports'
import { adminInventory, inventoryScope, sharedInventory } from '../shared/inventory'
import { staffRole } from '../shared/staff'

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' })
const due = () => {
  return new Date(Date.parse(today()) + 14 * 86400000).toISOString().slice(0, 10)
}

function Shell({ title, close, children, wide = false, composer = false }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className={'modal' + (wide ? ' wide' : '') + (composer ? ' compose-modal' : '')} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="modal-inner"><div className="modal-heading"><h2 id="dialog-title">{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={close}><X size={21} /></button></div>{children}</div>
  </dialog>
}

function Field({ label, children, ...props }) {
  const id = useId()
  return <div className="field"><label htmlFor={id}>{label}</label>{children ? React.cloneElement(children, { id }) : <input id={id} {...props} />}</div>
}

const Action = ({ children, onClick, primary, ...props }) => <button type="button" className={'button ' + (primary ? 'primary' : 'secondary')} onClick={onClick} {...props}>{children}</button>

function Form({ close, submit, label, children, disabled = false, danger = false }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function handle(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try { await submit(Object.fromEntries(new FormData(event.currentTarget))) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <form onSubmit={handle} className="modal-form">{children}{error && <p className="error" role="alert">{error}</p>}<div className="modal-actions"><Action onClick={close} disabled={busy}>Cancel</Action><button className={'button ' + (danger ? 'danger' : 'primary')} disabled={busy || disabled}>{busy ? (danger ? 'Deleting…' : 'Saving…') : label}</button></div></form>
}

export function Dialog({ dialog, data, close, show, perform, updateProfile, prepareLogo, pdf, email, emailConfigured }) {
  const { type, item } = dialog
  const scope = item?.id ? inventoryScope(item) : dialog.inventoryScope ?? sharedInventory
  const assets = data.assets.filter(asset => inventoryScope(asset) === scope)
  const categories = data.categories.filter(category => inventoryScope(category) === scope)
  const { payments } = data
  const save = (action, values, success) => perform(action, { ...values, inventoryScope: scope, ...(item?.id ? { id: item.id, revision: item.revision ?? null } : {}) }, success)
  if (type.endsWith('-delete')) return <DeleteRecord type={type} item={item} data={{ ...data, assets, categories }} close={close} save={save} />
  if (type === 'import') return <ImportForm kind={item.kind} scope={item.kind === 'invoice' && data.actor.role === 'Super admin' ? adminInventory : scope} close={close} perform={perform} />
  if (type === 'profile') return <ProfileForm actor={data.actor} close={close} updateProfile={updateProfile} />
  if (type === 'asset') return <Shell title={item ? 'Edit asset' : 'Add asset'} close={close}>
    {!categories.length ? <div className="modal-content"><p>Create a category before adding an asset.</p><Action primary onClick={() => show('category', undefined, scope)}>Add category</Action></div> :
      <Form close={close} label="Save asset" submit={values => save('asset', values, 'Asset saved.')}>
        <Field label="Product name" name="name" defaultValue={item?.name} required maxLength={120} autoFocus />
        <div className="form-grid"><Field label="SKU" name="sku" defaultValue={item?.sku} required maxLength={40} /><Field label="Category"><select name="category" defaultValue={item?.category || ''} required><option value="" disabled>Select category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field></div>
        <Field label="Description (optional)"><textarea name="description" defaultValue={item?.description ?? ''} rows={3} maxLength={300} placeholder="Model, specifications, or condition" /></Field>
        <div className="form-grid"><Field label="Purchase price (₹)" name="cost" type="number" min="0" step="0.01" defaultValue={item?.cost} required /><Field label="Selling price (₹)" name="price" type="number" min="0" step="0.01" defaultValue={item?.price} required /></div>
        <div className="form-grid"><Field label="Discount (%)" name="discount" type="number" min="0" max="100" step="0.01" defaultValue={item?.discount ?? 0} required /><Field label="Low stock threshold" name="threshold" type="number" min="0" step="1" defaultValue={item?.threshold ?? 5} required /></div>
        {!item && <Field label="Opening stock" name="stock" type="number" min="0" step="1" defaultValue="0" required />}
      </Form>}
  </Shell>
  if (type === 'assetInfo') {
    const product = assets.find(asset => asset.id === item.id) || item
    return <Shell title="Asset details" close={close}><div className="modal-content">
      <div className="detail-product"><ProductIcon category={product.category} /><div><h3>{product.name}</h3><p>{product.sku} · {categories.find(category => category.id === product.category)?.name}</p></div><Badge text={stockStatus(product)} /></div>
      {product.description && <div className="asset-description"><h4>Description</h4><p>{product.description}</p></div>}
      <div className="detail-grid">{[['Available stock', product.stock], ['Low stock threshold', product.threshold], ['Purchase price', money(product.cost)], ['Selling price', money(product.price)], ['Discount', product.discount + '%'], ['Net selling price', money(net(product))]].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
      <div className="modal-actions"><button type="button" className="button danger-outline" onClick={() => show('asset-delete', product)}>Delete asset</button><Action onClick={() => show('asset', product)}>Edit asset</Action><Action primary onClick={() => show('purchase', product)}><Plus size={16} /> Record purchase</Action></div>
    </div></Shell>
  }
  if (type === 'purchase') return <Purchase assets={assets} item={item} close={close} show={show} perform={perform} scope={scope} />
  if (type === 'category') return <Shell title={item ? 'Edit category' : 'Add category'} close={close}><Form close={close} label="Save category" submit={values => save('category', values, 'Category saved.')}><Field label="Category name" name="name" defaultValue={item?.name} required maxLength={120} autoFocus /><Field label="Description"><textarea name="description" defaultValue={item?.description} maxLength={300} rows={3} /></Field></Form></Shell>
  if (type === 'customer') return <Shell title={item ? 'Edit customer' : 'Add customer'} close={close}>
    <Form close={close} label="Save customer" submit={values => save('customer', values, 'Customer saved.')}>
      <Field label="Customer name" name="name" defaultValue={item?.name} required maxLength={120} autoFocus />
      <Field label="Company" name="company" defaultValue={item?.company} maxLength={120} />
      <Field label="Email" name="email" type="email" defaultValue={item?.email} maxLength={254} />
      <Field label="Customer address"><textarea name="address" defaultValue={item?.address} rows="3" maxLength={300} autoComplete="street-address" /></Field>
    </Form>
  </Shell>
  if (type === 'staff') return <StaffForm member={item.id ? item : null} role={staffRole(item)} close={close} save={save} />
  if (type === 'invoice') return <DocumentForm invoice={item} data={data} close={close} show={show} perform={perform} prepareLogo={prepareLogo} />
  if (type === 'branding') return <BrandingForm brand={data.branding} close={close} perform={perform} prepareLogo={prepareLogo} />
  if (type === 'payment' || type === 'payment-edit') {
    const existing = type === 'payment-edit' ? item : null
    const invoice = data.invoices.find(invoice => invoice.id === (existing?.invoiceId ?? item.id))
    if (!invoice) return <Shell title="Payment unavailable" close={close}><div className="modal-content"><p>The linked invoice is no longer available.</p></div></Shell>
    return <PaymentForm invoice={invoice} payment={existing} close={close} perform={perform} />
  }
  if (type === 'invoiceInfo') return <InvoiceInfo invoice={item} payments={payments.filter(payment => payment.invoiceId === item.id)} close={close} show={show} pdf={pdf} />
  if (type === 'email') {
    const customer = data.customers.find(customer => customer.id === item.customer.id)
    const customerEmail = customer?.email
    const label = documentStyle(item).label.toLowerCase()
    return <Shell title={'Email ' + label + ' · ' + item.number} close={close}>
      {emailConfigured && customerEmail ? <Form close={close} label={'Send ' + label} submit={() => email(item)}><p className="form-note">Send {invoiceFilename(item.number)} to <strong>{customerEmail}</strong>.</p></Form> :
        <div className="modal-content"><p>{!customer ? 'This customer was deleted from the workspace.' : !customerEmail ? 'Add an email address to this customer record to send their invoice.' : 'Connect Supabase and configure an SMTP provider to send invoice emails.'}</p><div className="modal-actions"><Action onClick={close}>Close</Action>{customer && !customerEmail && <Action primary onClick={() => show('customer', customer)}>Edit customer</Action>}</div></div>}
    </Shell>
  }
  return <Shell title="Help & support" close={close}><div className="modal-content"><div className="help-section"><h3>Set up stock</h3><p>Create categories and assets, then record purchases as inventory comes in.</p><h3>Invoice a sale</h3><p>Add a customer, choose a template and select products. Creating the invoice deducts the quantities from stock.</p><h3>Collect and report</h3><p>Open an invoice to download or email it, record incoming payments in Invoice Collections, and export sales records from Reports.</p>{data.branding.supportEmail && <p className="support-contact"><a className="link-button" href={'mailto:' + data.branding.supportEmail}>{data.branding.supportEmail}</a></p>}</div><div className="modal-actions"><Action onClick={close}>Close</Action></div></div></Shell>
}

function StaffForm({ member, role, close, save }) {
  const [resetting, setResetting] = useState(false)
  async function submit({ email, password, confirmation, status }) {
    if (password !== confirmation) throw new Error('The passwords do not match.')
    if (resetting) return save('staff-password', { email, password }, 'Manager password reset.')
    await save('staff', { email, scopeRole: role, role: status === 'Disabled' ? status : role, ...(password ? { password } : {}) }, password ? 'Manager account created.' : 'Workspace role saved.')
  }
  const title = resetting ? 'Reset manager password' : member ? 'Edit workspace role' : 'Add role'
  return <Shell title={title} close={close}>
    <Form key={title} close={resetting ? () => setResetting(false) : close} label={resetting ? 'Reset password' : 'Save role'} submit={submit}>
      <Field label="Account email" name="email" type="email" autoComplete="off" defaultValue={member?.email} readOnly={Boolean(member)} required autoFocus={!resetting} />
      {!resetting && <Field label="Role" value={role} readOnly />}
      {!resetting && member && <Field label="Status"><select name="status" defaultValue={member.role === 'Disabled' ? 'Disabled' : 'Active'}><option>Active</option><option>Disabled</option></select></Field>}
      {!resetting && member?.role === 'Manager' && <div><Action onClick={() => setResetting(true)}>Reset password</Action></div>}
      {!member && role === 'Manager' && (
        <p>Set a password for a new manager, or leave it blank to assign the role to an existing account.</p>
      )}
      {!member && role === 'Super admin' && <p>Enter the email of an existing verified account.</p>}
      {(resetting || (!member && role === 'Manager')) && <>
        <Field label={resetting ? 'New password' : 'Initial password'} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required={resetting} autoFocus={resetting} />
        <Field label="Confirm password" name="confirmation" type="password" autoComplete="new-password" maxLength={72} required={resetting} />
      </>}
    </Form>
  </Shell>
}

function ImportForm({ kind, scope, close, perform }) {
  const { label, required, optional, instructions } = importFormats[kind]
  const template = [...required, ...optional].join(',') + '\r\n'
  async function submit({ file }) {
    if (!file?.size || file.size > importMaxBytes) throw new Error('Choose a nonempty CSV file up to 64 KB.')
    const bytes = await file.arrayBuffer()
    let csv
    try { csv = new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
    catch { throw new Error('Save the file as UTF-8 CSV and try again.') }
    await perform('import', { kind, csv, inventoryScope: scope }, ({ count }) => 'Imported ' + count + (count === 1 ? ' record.' : ' records.'))
  }
  return <Shell title={'Import ' + label} close={close}>
    <Form close={close} label={'Import ' + label} submit={submit}>
      {scope === adminInventory && <p>Imports into the Super admin inventory.</p>}
      {instructions && <p>{instructions}</p>}
      <p>Use a UTF-8 CSV with up to {importMaxRows} data rows and a file size of 64 KB or less.</p>
      <a className="link-button" href={'data:text/csv;charset=utf-8,' + encodeURIComponent(template)} download={label + '-template.csv'}>Download CSV template</a>
      <Field label="CSV file" type="file" name="file" accept=".csv,text/csv" required />
    </Form>
  </Shell>
}

function DeleteRecord({ type, item, data, close, save }) {
  const kind = type.replace('-delete', '')
  const noun = kind === 'staff' ? staffRole(item) : kind === 'invoice' ? documentStyle(item).label : kind[0].toUpperCase() + kind.slice(1)
  const label = 'Delete ' + noun.toLowerCase()
  const products = kind === 'category' ? data.assets.filter(asset => asset.category === item.id) : []
  const alternatives = data.categories.filter(category => category.id !== item.id)
  const restrictedInvoice = kind === 'invoice' && (item.paid > 0 || data.payments.some(payment => payment.invoiceId === item.id))
  const blockedCategory = products.length > 0 && !alternatives.length
  const name = item.number || item.name || item.email || money(item.amount)
  const detail = {
    asset: 'The asset will be removed from active inventory. Its stock movements and invoice history will be retained.',
    category: blockedCategory ? 'Add another category before deleting this category or move its assets first.' : 'This category will be removed from the workspace.',
    customer: 'This contact will be removed from Users. Existing invoices will retain their billing details.',
    invoice: !postsSale(item) ? 'The document will be removed from the workspace. Its number will remain reserved.' : restrictedInvoice ? 'Delete its recorded payments in Invoice Collections before deleting this document.' : 'The quantities will be returned to stock. The document number will remain reserved.',
    payment: 'The payment will be removed from collections, and the outstanding invoice balance will increase by this amount.',
    staff: 'This person will lose access to this workspace immediately. You can restore access by assigning a new role to their existing sign-in account.'
  }[kind]
  return <Shell title={label} close={close}>
    <Form close={close} label={label} danger disabled={restrictedInvoice || blockedCategory} submit={values => save(type, kind === 'staff' ? { email: item.email } : values, noun + ' deleted.')}>
      <p>Delete <strong>{name}</strong>?</p><p className="delete-detail">{detail}</p>
      {products.length > 0 && alternatives.length > 0 && <Field label={'Move ' + products.length + (products.length === 1 ? ' asset' : ' assets') + ' to'}>
        <select name="replacement" required defaultValue=""><option value="" disabled>Select another category</option>{alternatives.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
      </Field>}
    </Form>
  </Shell>
}

function PaymentForm({ invoice, payment, close, perform }) {
  const label = payment ? 'Edit payment' : 'Record payment'
  const available = rounded(gap(invoice) + (payment?.amount ?? 0))
  const methods = ['Bank transfer', 'UPI', 'Card', 'Cash', 'Other']
  if (payment && !methods.includes(payment.method)) methods.push(payment.method)
  return <Shell title={label + ' · ' + invoice.number} close={close}>
    <Form close={close} label={payment ? 'Save payment' : label} submit={values => perform('payment', {
      ...values, id: invoice.id, ...(payment ? { paymentId: payment.id, revision: payment.revision ?? null } : {})
    }, payment ? 'Payment updated.' : 'Payment recorded.')}>
      <p className="form-note">Outstanding balance <strong>{money(gap(invoice))}</strong></p>
      <div className="form-grid">
        <Field label="Payment amount (₹)" name="amount" type="number" min="0.01" max={available} step="0.01" defaultValue={payment?.amount ?? available} required autoFocus />
        <Field label="Payment date" name="date" type="date" min={invoice.date} max={today()} defaultValue={payment?.date ?? today()} required />
      </div>
      <Field label="Payment method"><select name="method" defaultValue={payment?.method || methods[0]} required>{methods.map(method => <option key={method}>{method}</option>)}</select></Field>
    </Form>
  </Shell>
}

function ProfileForm({ actor, close, updateProfile }) {
  function save({ name, currentPassword, password, confirmation }) {
    if (!name.trim()) throw new Error('Enter a display name.')
    if (password !== confirmation) throw new Error('New passwords do not match.')
    if (password && !currentPassword) throw new Error('Enter your current password.')
    if (!password && currentPassword) throw new Error('Enter a new password or clear the current password field.')
    return updateProfile({ name: name.trim(), currentPassword, password })
  }
  return <Shell title="My profile" close={close}>
    <Form close={close} label="Save profile" submit={save}>
      <Field label="Display name" name="name" defaultValue={actor.name} required maxLength={80} autoComplete="name" autoFocus />
      <Field label="Sign-in email" name="username" defaultValue={actor.email} type="email" autoComplete="username" readOnly />
      <fieldset className="profile-password">
        <legend>Change password</legend>
        <p>Leave these fields blank to keep your current password.</p>
        <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" maxLength={256} />
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={256} />
        <Field label="Confirm new password" name="confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={256} />
      </fieldset>
    </Form>
  </Shell>
}

function useLogoUpload(onLogo, prepareLogo) {
  const [warning, setWarning] = useState('')
  const [reading, setReading] = useState(false)
  async function readLogo(event) {
    const file = event.target.files[0]
    if (!file) return
    setWarning('')
    const mime = file.type || (/\.png$/i.test(file.name) ? 'image/png' : /\.jpe?g$/i.test(file.name) ? 'image/jpeg' : '')
    if (!['image/png', 'image/jpeg'].includes(mime) || file.size > logoMaxBytes) {
      event.target.value = ''
      return setWarning('Choose a PNG or JPG file up to 300 KB.')
    }
    setReading(true)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const data = 'data:' + mime + ';base64,' + btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
      onLogo(await prepareLogo(data))
    } catch (err) {
      setWarning(err.message)
    } finally {
      event.target.value = ''
      setReading(false)
    }
  }
  return { readLogo, reading, warning, clearWarning: () => setWarning('') }
}

function LogoPicker({ label, logo, reading, readLogo }) {
  const id = useId()
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <div className="invoice-logo-picker">
      <Upload size={16} /><span>{reading ? 'Processing logo…' : logo ? 'Replace logo' : 'Upload logo'}</span>
      <input id={id} type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" onChange={readLogo} disabled={reading} />
    </div>
  </div>
}

function BrandingForm({ brand, close, perform, prepareLogo }) {
  const [draft, setDraft] = useState(brand)
  const update = (key, value) => setDraft(current => ({ ...current, [key]: value }))
  const { readLogo, reading, warning, clearWarning } = useLogoUpload(logo => update('logo', logo), prepareLogo)
  return <Shell title="Workspace branding" close={close}>
    <Form close={close} label="Save branding" disabled={reading} submit={() => perform('branding', draft, 'Workspace branding updated.')}>
      <div className="branding-sample" style={{ '--sample-accent': readableAccent(draft.accent) }}>
        {draft.logo ? <img src={draft.logo} alt="Workspace logo preview" /> : <span><Package size={23} /></span>}
        <div>{!draft.logo && visibleBrandName(draft.name) && <strong>{draft.name}</strong>}<small>{draft.workspace || defaultBrand.workspace}</small></div>
      </div>
      <div className="form-grid"><Field label="Brand name" value={draft.name} onChange={event => update('name', event.target.value)} maxLength={35} required /><Field label="Workspace name" value={draft.workspace} onChange={event => update('workspace', event.target.value)} maxLength={60} required /></div>
      <div className="form-grid"><Field label="Invoice business name" value={draft.businessName} onChange={event => update('businessName', event.target.value)} maxLength={80} required /><Field label="Accent color" type="color" value={draft.accent} onChange={event => update('accent', event.target.value)} /></div>
      <Field label="Support and invoice reply email" type="email" value={draft.supportEmail} onChange={event => update('supportEmail', event.target.value)} maxLength={254} />
      <Field label="Invoice business address"><textarea value={draft.invoiceAddress} onChange={event => update('invoiceAddress', event.target.value)} maxLength={240} rows={2} /></Field>
      <LogoPicker label="Logo" logo={draft.logo} reading={reading} readLogo={readLogo} />
      {warning && <p className="error" role="alert">{warning}</p>}
      <div className="branding-upload"><small>PNG or JPG up to 300 KB.</small>{draft.logo && <Action disabled={reading} onClick={() => { update('logo', ''); clearWarning() }}>Remove logo</Action>}</div>
    </Form>
  </Shell>
}

function Purchase({ assets, item, close, show, perform, scope }) {
  const [id, setId] = useState(item?.id || '')
  const asset = assets.find(product => product.id === id)
  return <Shell title="Record purchase" close={close}>{!assets.length ? <div className="modal-content"><p>Add an asset before recording a purchase.</p><Action primary onClick={() => show('asset', undefined, scope)}>Add asset</Action></div> :
    <Form close={close} label="Record purchase" submit={values => perform('purchase', { ...values, inventoryScope: scope }, 'Purchase recorded and stock updated.')}>
      <Field label="Asset"><select name="id" value={id} required onChange={event => setId(event.target.value)}><option value="" disabled>Select asset</option>{assets.map(product => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></Field>
      <div className="form-grid"><Field label="Quantity" name="quantity" type="number" min="1" step="1" defaultValue="1" required /><Field key={id} label="Unit purchase cost (₹)" name="unitCost" type="number" min="0" step="0.01" defaultValue={asset?.cost} required /></div>
      <Field label="Purchase date" name="date" type="date" defaultValue={today()} required />
    </Form>}</Shell>
}

let nextLine = 0
const newLine = () => ({ key: ++nextLine, assetId: '', quantity: 1, discount: 0, hsn: '', partNumber: '', shipped: '', unit: 'PCS', gstRate: '', description: '' })

function HeaderBrandingChoice({ value = 'logo', onChange, name, defaultName, onNameChange }) {
  const group = useId()
  return <><fieldset className="invoice-brand-choice">
    <legend>Header branding</legend>
    <div>{Object.entries(invoiceBrandModes).map(([mode, label]) => <label key={mode}>
      <input type="radio" name={group} value={mode} checked={value === mode} onChange={() => onChange(mode)} />{label}
    </label>)}</div>
  </fieldset>
  {value === 'name' && <Field label="Brand name" value={name ?? ''} placeholder={defaultName} maxLength={invoiceBrandNameMax} onChange={event => onNameChange(event.target.value)} />}
  </>
}

function DocumentForm({ invoice, data, close, show, perform, prepareLogo }) {
  const [type, setType] = useState(() => documentType(invoice))
  const selector = <Field label="Document type"><select value={type} disabled={Boolean(invoice)} onChange={event => setType(event.target.value)}>
    {Object.entries(documentTypes).map(([id, type]) => <option key={id} value={id}>{type.label}</option>)}
  </select></Field>
  if (type === 'receipt') return <ReceiptForm invoice={invoice} data={data} selector={selector} close={close} perform={perform} />
  const scope = invoice ? inventoryScope(invoice) : data.actor.role === 'Super admin' ? adminInventory : sharedInventory
  return <InvoiceForm type={type} selector={selector} invoice={invoice} currentPaid={data.invoices.find(record => record.id === invoice?.id)?.paid}
    assets={data.assets.filter(asset => inventoryScope(asset) === scope)} customers={data.customers.filter(customer => inventoryScope(customer) === scope)}
    brand={data.branding} close={close} show={(type, item) => show(type, item, scope)} perform={perform} prepareLogo={prepareLogo} scope={scope} />
}

function InvoiceForm({ type, selector, invoice, currentPaid, assets, customers, brand, close, show, perform, prepareLogo, scope }) {
  const previewRef = useRef(null)
  const [lines, setLines] = useState(() => invoice
    ? invoice.lines.map((line, sourceIndex) => ({ ...newLine(), ...line, sourceIndex }))
    : [newLine()])
  const [draft, setDraft] = useState(() => ({
    customerId: invoice?.customer.id || '', template: invoice?.template || 'Modern',
    date: invoice?.date || today(), dueDate: invoice?.dueDate || due(), notes: invoice?.notes || '',
    number: invoice?.number || '', taxRate: invoice?.tax?.rate ?? '', logo: invoice?.logo ?? null,
    logoScale: invoice?.logoScale ?? 100, accent: invoice?.accent || null,
    brandingMode: invoice ? invoice.brandingMode : 'logo', headerName: invoice?.headerName ?? ''
  }))
  const updateDraft = (key, value) => setDraft(current => ({ ...current, [key]: value }))
  const { readLogo, reading, warning, clearWarning } = useLogoUpload(logo => updateDraft('logo', logo), prepareLogo)
  const [billFrom, setBillFrom] = useState(() => invoiceBillFrom(brand, invoice))
  const updateBillFrom = key => event => setBillFrom(current => ({ ...current, [key]: event.target.value }))
  const [gst, setGst] = useState(() => ({
    mode: '', roundOff: '0', reverseCharge: false,
    supplierName: visibleBrandName(brand.businessName) || '', supplierAddress: brand.invoiceAddress, supplierEmail: brand.supportEmail,
    ...invoice?.gst
  }))
  const { label, dueLabel } = documentTypes[type]
  const noun = label.toLowerCase()
  const sale = postsSale({ type })
  const purchaseOrder = type === 'purchase-order'
  const recipient = purchaseOrder ? 'Supplier' : 'Customer'
  const template = !sale && draft.template === gstTemplate ? 'Modern' : draft.template
  const stockById = new Map(assets.map(asset => [asset.id, asset.stock]))
  for (const line of invoice?.lines || []) stockById.set(line.assetId, (stockById.get(line.assetId) || 0) + line.quantity)
  const available = sale ? assets.filter(asset => stockById.get(asset.id) > 0) : assets
  const assetById = new Map(assets.map(asset => [asset.id, asset]))
  const selectedAsset = line => line.sourceIndex != null ? invoice?.lines[line.sourceIndex] : assetById.get(line.assetId)
  const customerOptions = invoice && !customers.some(customer => customer.id === invoice.customer.id)
    ? [invoice.customer, ...customers] : customers
  const priceOf = (line, asset) => purchaseOrder ? (line.unitPrice ?? (line.sourceIndex != null ? asset?.price : asset?.cost) ?? '') : asset?.price
  const previewLines = lines.flatMap(line => {
    const asset = selectedAsset(line)
    const price = Number(priceOf(line, asset))
    return asset ? [{ ...line, name: asset.name, price, total: rounded(price * (1 - Number(line.discount) / 100) * Number(line.quantity)) }] : []
  })
  const isGst = template === gstTemplate
  const gstTax = isGst ? gstAmounts(previewLines, gst.mode, gst.roundOff, gst.reverseCharge) : null
  const tax = isGst ? null : invoiceTax(previewLines, Number(draft.taxRate) || 0)
  const total = (gstTax || tax).total
  const previewBrand = invoiceBrand(brand, draft)
  const usingLogo = draft.brandingMode !== 'name'
  const invoiceNumber = (isGst ? invoice?.number : draft.number.trim() || invoice?.number) || 'Draft'
  const prerequisites = !invoice && (!customers.length || !available.length)
  const customer = invoice?.customer.id === draft.customerId ? invoice.customer : customerOptions.find(customer => customer.id === draft.customerId)
  const paid = currentPaid ?? invoice?.paid ?? 0
  function changeCustomer(event) {
    const customerId = event.target.value
    const address = customerOptions.find(customer => customer.id === customerId)?.address?.slice(0, 240) || ''
    setGst(current => !current.billingAddress || current.billingAddress === customer?.address?.slice(0, 240) ? { ...current, billingAddress: address } : current)
    updateDraft('customerId', customerId)
  }
  function update(line, fields) { setLines(current => current.map(item => item.key === line.key ? { ...item, ...fields } : item)) }
  function changeAsset(line, assetId) {
    update(line, { assetId, sourceIndex: null, unitPrice: undefined, discount: purchaseOrder ? 0 : assetById.get(assetId)?.discount ?? 0, hsn: '', partNumber: '', shipped: '', unit: 'PCS', gstRate: '', description: '' })
  }
  const handle = key => event => updateDraft(key, event.target.value)
  const templatePicker = <Field label="PDF template"><select value={template} onChange={handle('template')}>{Object.keys(invoiceStyles).filter(template => sale || template !== gstTemplate).map(template => <option key={template}>{template}</option>)}</select></Field>
  return <Shell title={invoice ? 'Edit ' + noun + ' · ' + invoice.number : 'New ' + noun} close={close} composer><div className="invoice-composer">
    <Form close={close} label={invoice ? 'Save ' + noun : 'Create ' + noun} disabled={prerequisites || reading} submit={() => perform('invoice', {
      ...draft, type, template, inventoryScope: scope, lines: purchaseOrder ? lines.map(line => ({ ...line, unitPrice: priceOf(line, selectedAsset(line)) })) : lines,
      ...(isGst ? { gst } : { billFrom }), ...(invoice ? { id: invoice.id, revision: invoice.revision ?? null } : {})
    }, invoice ? label + ' updated.' : sale ? label + ' created and stock updated.' : label + ' created.')}>
      {selector}
      {scope === adminInventory && <p className="form-note">Uses Super admin products and customers.</p>}
      {prerequisites && <div className="form-note"><span>{!customers.length ? 'Add a contact for this document.' : sale ? 'Add or restock a product for this document.' : 'Add a product for this document.'}</span><Action onClick={() => show(!customers.length ? 'customer' : (assets.length ? 'purchase' : 'asset'))}>{!customers.length ? 'Add customer' : (assets.length ? 'Record purchase' : 'Add asset')}</Action></div>}
      <div className="form-grid"><Field label={recipient}><select value={draft.customerId} onChange={changeCustomer} required disabled={paid > 0}><option value="" disabled>Select {recipient.toLowerCase()}</option>{customerOptions.map(customer => <option key={customer.id} value={customer.id}>{customer.company ? customer.company + ' · ' : ''}{customer.name}</option>)}</select></Field>
        {templatePicker}</div>
      {!isGst && <div className="form-grid">
        <Field label={label + ' number'} value={draft.number} maxLength={32} placeholder={invoice?.number || 'Auto-generated'} onChange={handle('number')} />
        <Field label="Tax rate (%)" type="number" min="0" max="100" step="0.01" value={draft.taxRate} placeholder="0" onChange={handle('taxRate')} />
      </div>}
      <button type="button" className="button secondary preview-jump" onClick={() => { previewRef.current.focus({ preventScroll: true }); previewRef.current.scrollIntoView({ block: 'start' }) }}><FileText size={16} /> View template preview</button>
      <div className="form-grid"><Field label={label + ' date'} type="date" max={today()} value={draft.date} onChange={handle('date')} required /><Field label={dueLabel} type="date" min={draft.date} value={draft.dueDate} onChange={handle('dueDate')} required /></div>
      <fieldset className="invoice-appearance">
        <legend>Invoice appearance</legend>
        <HeaderBrandingChoice value={draft.brandingMode} onChange={mode => { updateDraft('brandingMode', mode); clearWarning() }}
          name={draft.headerName} defaultName={brand.name} onNameChange={name => updateDraft('headerName', name)} />
        <div className={usingLogo ? 'form-grid' : undefined}>
          {usingLogo && <LogoPicker label="Invoice logo" logo={draft.logo} reading={reading} readLogo={readLogo} />}
          <Field label="Invoice color" type="color" value={previewBrand.accent} onChange={handle('accent')} />
        </div>
        {usingLogo && warning && <p className="error" role="alert">{warning}</p>}
        {(usingLogo || draft.accent) && <div className="invoice-brand-actions">
          {usingLogo && <small>{draft.logo ? 'Custom logo selected' : 'PNG or JPG up to 300 KB'}</small>}
          {usingLogo && draft.logo !== null && brand.logo && <Action disabled={reading} onClick={() => { updateDraft('logo', null); clearWarning() }}>Use workspace logo</Action>}
          {draft.accent && <Action onClick={() => updateDraft('accent', null)}>Use workspace color</Action>}
        </div>}
      </fieldset>
      {isGst && <GstFields gst={gst} setGst={setGst} />}
      {!isGst && <fieldset className="invoice-billing">
        <legend>Bill From</legend>
        <div className="form-grid">
          <Field label="Billing name" maxLength={80} value={billFrom.name} onChange={updateBillFrom('name')} />
          <Field label="Billing email" type="email" maxLength={254} value={billFrom.email} onChange={updateBillFrom('email')} />
        </div>
        <Field label="Billing address"><textarea rows="2" maxLength={240} value={billFrom.address} onChange={updateBillFrom('address')} /></Field>
      </fieldset>}
      <div className="invoice-line-section"><h3>{label} items</h3>{isGst && <p className="gst-form-hint">Selling prices exclude GST. Use the GST rate that applies to each item.</p>}{lines.map(line => {
        const asset = selectedAsset(line)
        const archived = asset && !assetById.has(line.assetId)
        return <div className="invoice-line" key={line.key}>
          <Field label="Product"><select value={line.assetId} required onChange={event => changeAsset(line, event.target.value)}><option value="" disabled>Select product</option>{archived && <option value={line.assetId}>{asset.name} (deleted)</option>}{available.map(product => <option key={product.id} value={product.id}>{product.name}{sale ? ' (' + stockById.get(product.id) + ' available)' : ''}</option>)}</select></Field>
          <Field label="Qty" type="number" min="1" max={sale ? (archived ? asset.quantity : stockById.get(line.assetId)) : 1e6} value={line.quantity} onChange={event => update(line, { quantity: event.target.value })} required />
          <Field label="Discount %" type="number" min="0" max="100" step="0.01" value={line.discount} onChange={event => update(line, { discount: event.target.value })} required />
          <button className="icon-button" type="button" aria-label="Remove item" disabled={lines.length === 1} onClick={() => setLines(current => current.filter(item => item.key !== line.key))}><Trash2 size={17} /></button>
          {asset && (purchaseOrder ? <div className="line-price"><Field label="Unit purchase cost (₹)" type="number" min="0" step="0.01" value={priceOf(line, asset)} onChange={event => update(line, { unitPrice: event.target.value })} required /></div> : <small className="line-price">{money(asset.price)} per unit</small>)}
          {isGst && <GstLineFields line={line} update={value => update(line, value)} />}
        </div>
      })}<Action onClick={() => setLines(current => [...current, newLine()])} disabled={lines.length >= 100 || !available.length}><Plus size={16} /> Add item</Action></div>
      <Field label={label + ' notes'}><textarea value={draft.notes} onChange={handle('notes')} rows="2" maxLength={1000} /></Field>
      {tax?.rate > 0 && <div className="form-note"><span>Subtotal <strong>{money(tax.subtotal)}</strong></span><span>Tax ({tax.rate}%) <strong>{money(tax.amount)}</strong></span></div>}
      <p className="form-note">{label} total <strong>{money(total)}</strong></p>
    </Form>
    {gstTax ? <GstPreview previewRef={previewRef} type={type} brand={previewBrand} draft={draft} customer={customer} gst={gst} tax={gstTax} invoice={invoice} paid={paid} onLogoScale={value => updateDraft('logoScale', value)} /> : <InvoicePreview previewRef={previewRef} type={type} brand={previewBrand} draft={{ ...draft, template }} customer={customer} billFrom={billFrom} lines={previewLines} tax={tax} number={invoiceNumber} paid={paid} onLogoScale={value => updateDraft('logoScale', value)} />}
  </div></Shell>
}

function ReceiptForm({ invoice, data, selector, close, perform }) {
  const [paymentId, setPaymentId] = useState(invoice?.receipt.paymentId || '')
  const [draft, setDraft] = useState(() => ({
    number: invoice?.number || '', template: invoice?.template || 'Modern', notes: invoice?.notes || '',
    logoScale: invoice?.logoScale, brandingMode: invoice?.brandingMode, headerName: invoice?.headerName
  }))
  const set = (key, value) => setDraft(current => ({ ...current, [key]: value }))
  const invoiceMap = new Map(data.invoices.map(invoice => [invoice.id, invoice]))
  const payments = data.payments.filter(payment => (!payment.receiptIssued || payment.id === invoice?.receipt.paymentId) && invoiceMap.has(payment.invoiceId))
  const payment = payments.find(payment => payment.id === paymentId)
  const source = invoiceMap.get(payment?.invoiceId)
  const document = invoice || source || {}
  const brandingMode = draft.brandingMode ?? document.brandingMode
  const headerName = draft.headerName ?? document.headerName
  const branding = invoiceBrand(data.branding, { ...document, brandingMode, headerName })
  const logoScale = draft.logoScale ?? source?.logoScale ?? 100
  return <Shell title={invoice ? 'Edit receipt · ' + invoice.number : 'New receipt'} close={close} composer>
    <div className="invoice-composer">
      <Form close={close} label={invoice ? 'Save receipt' : 'Create receipt'} disabled={!payment} submit={() => perform('invoice', {
        ...draft, type: 'receipt', paymentId, logoScale, brandingMode, headerName, ...(invoice ? { id: invoice.id, revision: invoice.revision ?? null } : {})
      }, invoice ? 'Receipt updated.' : 'Receipt created.')}>
        {selector}
        <Field label="Recorded payment"><select value={paymentId} disabled={Boolean(invoice)} required onChange={event => setPaymentId(event.target.value)}>
          <option value="" disabled>Select recorded payment</option>
          {payments.map(payment => <option key={payment.id} value={payment.id}>{invoiceMap.get(payment.invoiceId).number} · {dateLabel(payment.date)} · {money(payment.amount)}</option>)}
        </select></Field>
        {!payments.length && <p className="form-note">Record a payment in Invoice Collections before issuing a receipt.</p>}
        <div className="form-grid">
          <Field label="Receipt number" maxLength={32} placeholder="Auto-generated" value={draft.number} onChange={event => set('number', event.target.value)} />
          <Field label="PDF template"><select value={draft.template} onChange={event => set('template', event.target.value)}>
            {Object.keys(invoiceStyles).filter(template => template !== gstTemplate).map(template => <option key={template}>{template}</option>)}
          </select></Field>
        </div>
        <HeaderBrandingChoice value={brandingMode} onChange={mode => set('brandingMode', mode)}
          name={headerName} defaultName={data.branding.name} onNameChange={name => set('headerName', name)} />
        <Field label="Receipt notes"><textarea rows="2" maxLength={1000} value={draft.notes} onChange={event => set('notes', event.target.value)} /></Field>
      </Form>
      <InvoicePreview type="receipt" brand={branding} draft={{ ...draft, logoScale, date: payment?.date }}
        customer={source?.customer} billFrom={invoiceBillFrom(data.branding, invoice || source)}
        lines={payment ? [receiptLine(source.number, payment.amount)] : []} tax={{ rate: 0, total: payment?.amount ?? 0 }}
        number={draft.number.trim() || invoice?.number || 'Draft'} receipt={payment ? { invoiceNumber: source.number, sourceType: documentType(source), method: payment.method } : null}
        onLogoScale={value => set('logoScale', value)} />
    </div>
  </Shell>
}

function GstFields({ gst, setGst }) {
  function set(key, value) {
    setGst(current => ({ ...current, [key]: value }))
  }
  return <div className="gst-fields" onInvalid={event => {
    const group = event.target.closest('details')
    if (group) group.open = true
  }}>
    <div className="form-grid">
      <Field label="GST treatment"><select value={gst.mode} onChange={event => set('mode', event.target.value)} required>
        <option value="" disabled>Select GST treatment</option><option value="igst">IGST</option><option value="sgst">CGST + SGST</option><option value="utgst">CGST + UTGST</option>
      </select></Field>
      <Field label="Round-off adjustment (₹)" type="number" min="-1" max="1" step="0.01" value={gst.roundOff} onChange={event => set('roundOff', event.target.value)} required />
    </div>
    <label className="gst-checkbox"><input type="checkbox" checked={gst.reverseCharge} onChange={event => set('reverseCharge', event.target.checked)} /> Tax payable by the recipient under reverse charge</label>
    {gstSections.map(({ title, fields }, index) => <details key={title} open={index <= 1 || undefined}>
      <summary>{title}</summary>
      <div className="form-grid gst-details">{fields.map(({ key, label, type = 'text', max = 120, required }) =>
        type === 'textarea'
          ? <Field key={key} label={label}><textarea rows="2" maxLength={max} required={required} value={gst[key] || ''} onChange={event => set(key, event.target.value)} /></Field>
          : <Field key={key} label={label} type={type} maxLength={max} required={required} value={gst[key] || ''} {...(type === 'number' ? { min: '0', step: '0.01' } : {})} onChange={event => set(key, event.target.value)} />
      )}</div>
    </details>)}
  </div>
}

function GstLineFields({ line, update }) {
  const handle = key => event => update({ [key]: event.target.value })
  return <div className="gst-line-fields">
    <Field label="HSN / SAC" inputMode="numeric" maxLength={8} pattern="[0-9]{4}|[0-9]{6}|[0-9]{8}" value={line.hsn} onChange={handle('hsn')} required />
    <Field label="Part No." maxLength={48} value={line.partNumber} onChange={handle('partNumber')} />
    <Field label="Unit" maxLength={12} value={line.unit} onChange={handle('unit')} required />
    <Field label="Shipped qty" type="number" min="0" step="1" placeholder={line.quantity || '0'} value={line.shipped} onChange={handle('shipped')} />
    <Field label="GST rate (%)" type="number" min="0" max="100" step="0.01" value={line.gstRate} onChange={handle('gstRate')} required />
    <Field label="Item details" maxLength={200} value={line.description} onChange={handle('description')} />
  </div>
}

const invoiceCurrency = amount => amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function LogoSizeControl({ value, onChange }) {
  const id = useId()
  return <div className="preview-logo-size">
    <label htmlFor={id}>Logo size</label>
    <input id={id} type="range" min={minimumLogoScale} max="100" step="1" value={value} onChange={event => onChange(Number(event.target.value))} />
    <output htmlFor={id}>{value}%</output>
  </div>
}

function InvoiceLogo({ logo, percent }) {
  const [image, setImage] = useState(null)
  const fitted = image?.logo === logo ? fitLogo(image.width, image.height, percent) : null
  return <img src={logo} alt="Invoice logo"
    style={fitted ? { width: `min(${fitted.width}px, ${percent}%)` } : undefined}
    onLoad={event => {
      const { naturalWidth, naturalHeight } = event.currentTarget
      if (naturalWidth && naturalHeight) setImage({ logo, width: naturalWidth, height: naturalHeight })
    }}
  />
}

function GstPreview({ previewRef, type, brand, draft, customer, gst, tax, invoice, paid, onLogoScale }) {
  const [supplier, buyer, shipping, references, ...extras] = gstDisplaySections(gst, customer)
  const meta = { ...references, entries: [['Invoice No.', invoice?.number || 'Draft'], ['Dated', draft.date], ['Due date', draft.dueDate], ['Reverse charge', gst.reverseCharge ? 'Yes' : 'No'], ...references.entries] }
  const parties = [{ ...supplier, title: 'Bill From (Supplier)' }, { ...buyer, title: 'Bill To (Buyer)' }, meta, shipping.entries.length ? shipping : { ...shipping, entries: [['Delivery address', 'Same as billing']] }]
  const balance = invoiceBalanceDue(tax.total, paid)
  const headerName = brand.headerName || (!draft.brandingMode ? gst.supplierName : '')
  const amounts = [
    ['Taxable value', tax.taxable], ...tax.taxes.map(item => [item.label, item.amount]),
    ['Round off', tax.roundOff], ['Total', tax.total], ...(balance === null ? [] : [['Balance Due', balance]])
  ]
  return <aside ref={previewRef} tabIndex={-1} className="preview-pane" aria-label="Invoice template preview">
    <div className="preview-label"><span><FileText size={16} /> Template preview</span><strong>{gstTemplate}</strong></div>
    {brand.logo && <LogoSizeControl value={draft.logoScale} onChange={onLogoScale} />}
    <article className="preview-paper preview-banner preview-solid gst-preview" style={{ '--template-accent': templateAccent(brand) }}>
      <div className="preview-head"><div className="preview-company">{brand.logo
        ? <InvoiceLogo logo={brand.logo} percent={draft.logoScale} />
        : headerName && <strong>{headerName}</strong>}</div><div><strong>{type === 'bill' ? 'TAX BILL' : 'TAX INVOICE'}</strong><small>{invoice?.number || 'Draft'}</small></div></div>
      <div className="gst-preview-parties">{parties.map(({ title, entries }) => <GstPreviewInfo key={title} title={title} entries={entries} />)}</div>
      <div className="gst-table-scroll" tabIndex="0" aria-label="GST invoice items">
        <table aria-label="Preview GST line items"><thead><tr>{['#', 'Description', 'HSN / SAC', 'Quantity', 'Unit rate', 'Disc.', 'GST', 'Taxable amt'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{tax.items.length ? tax.items.map((item, index) => <tr key={item.key}>
            <td>{index + 1}</td><td>{item.name}{item.partNumber && <small>Part No. {item.partNumber}</small>}{item.description && <small>{item.description}</small>}</td><td>{item.hsn || '—'}</td>
            <td>{item.quantity} {item.unit}<small>Billed</small>{item.shipped === '' ? item.quantity : item.shipped} {item.unit}<small>Shipped</small></td>
            <td>{invoiceCurrency(item.price)}<small>Excl. tax</small>{invoiceCurrency(item.rateInclusive)}<small>Incl. tax</small></td>
            <td>{item.discount}%</td><td>{item.gstRate || '0'}%</td><td>{invoiceCurrency(item.total)}</td>
          </tr>) : <tr><td className="preview-placeholder" colSpan="8">Add items to preview the invoice.</td></tr>}</tbody>
        </table>
      </div>
      <div className="gst-preview-parties">
        <GstPreviewInfo title="Amounts in words" entries={[[ 'Amount chargeable', inrInWords(tax.total)], ['Tax amount', inrInWords(tax.tax)], ...gstQuantities(tax.items)]} />
        <GstPreviewInfo title="Invoice totals (INR)" entries={amounts.map(([label, value]) => [label, invoiceCurrency(value)])} />
      </div>
      {gst.reverseCharge && <p className="preview-notes">GST payable by the recipient.</p>}
      {tax.breakdown.length > 0 && tax.taxes.length > 0 && <table aria-label="GST breakdown"><thead><tr>{['GST rate', 'Taxable value', ...tax.taxes.map(item => item.label), 'Total tax'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{tax.breakdown.map(group => <tr key={group.rate}><td>{group.rate}%</td><td>{invoiceCurrency(group.taxable)}</td>{group.amounts.map((value, index) => <td key={index}>{invoiceCurrency(value)}</td>)}<td>{invoiceCurrency(group.amounts.reduce((sum, value) => sum + value, 0))}</td></tr>)}</tbody></table>}
      {extras.filter(section => section.entries.length).map(section => <GstPreviewInfo key={section.title} {...section} />)}
      {draft.notes && <p className="preview-notes">{draft.notes}</p>}
      <div className="gst-preview-signatures"><span>Customer signature</span><span>{gst.signatory || 'Authorised signatory'}</span></div>
    </article>
  </aside>
}

function GstPreviewInfo({ title, entries }) {
  return <section className="gst-preview-info"><strong>{title}</strong>{entries.length ? <dl>{entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : <p className="preview-placeholder">—</p>}</section>
}

function InvoicePreview({ previewRef, type, brand, draft, customer, billFrom, lines, tax, number, receipt, paid, onLogoScale }) {
  const style = invoiceStyles[draft.template]
  const document = documentTypes[type]
  const classes = [style.banner && 'preview-banner', style.serif && 'preview-serif', style.filledTable && 'preview-solid'].filter(Boolean).join(' ')
  const format = invoiceCurrency
  const seller = [billFrom.name, billFrom.address, billFrom.email].filter(Boolean)
  const balance = postsSale({ type }) ? invoiceBalanceDue(tax.total, paid) : null
  return <aside ref={previewRef} tabIndex={-1} className="preview-pane" aria-label="Invoice template preview">
    <div className="preview-label"><span><FileText size={16} /> Template preview</span><strong>{draft.template}</strong></div>
    {brand.logo && <LogoSizeControl value={draft.logoScale} onChange={onLogoScale} />}
    <article className={'preview-paper ' + classes} style={{ '--template-accent': templateAccent(brand) }}>
      <div className="preview-head">
        <div className="preview-company">{brand.logo ? <InvoiceLogo logo={brand.logo} percent={draft.logoScale} /> : brand.headerName && <strong>{brand.headerName}</strong>}</div>
        <div><strong>{document.label.toUpperCase()}</strong><small>{number}</small></div>
      </div>
      <div className="preview-parties">
        <div className="preview-billing">
          <section><strong>BILL FROM</strong>{seller.length ? seller.map((value, index) => <span key={index}>{value}</span>) : <span className="preview-placeholder">Enter billing details</span>}</section>
          <section><strong>{type === 'purchase-order' ? 'SUPPLIER' : 'BILL TO'}</strong>{customer
            ? [customer.name, customer.company, customer.address, customer.email].filter(Boolean).map((value, index) => <span key={index}>{value}</span>)
            : <span className="preview-placeholder">{type === 'receipt' ? 'Select a payment' : 'Select a ' + (type === 'purchase-order' ? 'supplier' : 'customer')}</span>}</section>
        </div>
        <div>{type === 'receipt' ? <><span>Payment date {draft.date || '—'}</span>{receipt && <><span>{documentStyle({ type: receipt.sourceType }).label} {receipt.invoiceNumber}</span><span>Method {receipt.method}</span></>}</> :
          <><span>Issued {draft.date || '—'}</span><span>{document.dueLabel} {draft.dueDate || '—'}</span></>}</div>
      </div>
      <table aria-label="Preview line items"><thead><tr>{['Item', 'Qty', 'Unit price', 'Disc.', 'Total'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{lines.length ? lines.map((line, index) => <tr key={line.key ?? index}><td>{line.name}</td><td>{line.quantity}</td><td>{format(line.price)}</td><td>{line.discount}%</td><td>{format(line.total)}</td></tr>) : <tr><td className="preview-placeholder" colSpan="5">{type === 'receipt' ? 'Select a payment to preview the receipt.' : 'Add an item to preview this document.'}</td></tr>}</tbody>
      </table>
      <div className="preview-totals">
        {tax.rate > 0 && <><span>Subtotal INR {format(tax.subtotal)}</span><span>Tax ({tax.rate}%) INR {format(tax.amount)}</span></>}
        <strong>{type === 'receipt' ? 'Amount Received' : 'Total'} INR {format(tax.total)}</strong>
        {balance !== null && <span>Balance Due INR {format(balance)}</span>}
      </div>
      {draft.notes && <p className="preview-notes">{draft.notes}</p>}
    </article>
  </aside>
}

function InvoiceInfo({ invoice, payments, close, show, pdf }) {
  const label = documentStyle(invoice).label
  const noun = label.toLowerCase()
  const sale = postsSale(invoice)
  return <Shell title={invoice.number} close={close} wide><div className="modal-content">
    <div className="detail-product"><span className="product-icon sage"><FileText size={20} /></span><div><h3>{invoice.customer.company || invoice.customer.name}</h3><p>{label} · {invoice.receipt ? invoice.receipt.invoiceNumber + ' · ' + invoice.receipt.method : documentStyle(invoice).dueLabel + ' ' + dateLabel(invoice.dueDate)}</p></div><Badge text={invoice.status} /></div>
    <div className="detail-grid">{[['Issued', dateLabel(invoice.date)], ['Template', invoice.template], [invoice.receipt ? 'Amount received' : 'Total', money(invoice.total)], ...(sale ? [['Paid', money(invoice.paid)], ['Balance due', money(gap(invoice))]] : []), ['Last emailed', dateLabel(invoice.sentAt)]].map(([key, value]) => <div key={key}><small>{key}</small><strong>{value}</strong></div>)}</div>
    {invoice.gst && <div className="form-note"><span>Taxable value <strong>{money(invoice.gst.taxable)}</strong></span>{invoice.gst.taxes.map(tax => <span key={tax.label}>{tax.label} <strong>{money(tax.amount)}</strong></span>)}{invoice.gst.reverseCharge && <span>GST payable by the recipient</span>}</div>}
    {invoice.tax && <div className="form-note"><span>Subtotal <strong>{money(invoice.tax.subtotal)}</strong></span><span>Tax ({invoice.tax.rate}%) <strong>{money(invoice.tax.amount)}</strong></span></div>}
    <Table columns={invoice.gst ? ['Product', 'HSN / SAC', 'Qty', 'Discount', 'GST rate', 'Taxable amount'] : ['Product', 'Qty', 'Discount', 'Total']} rows={invoice.lines.map((line, index) => ({
      id: index,
      cells: invoice.gst ? [line.name, line.hsn, line.quantity + ' ' + line.unit, line.discount + '%', line.gstRate + '%', money(line.total)] : [line.name, line.quantity, line.discount + '%', money(line.total)]
    }))} />
    {invoice.notes && <p>{invoice.notes}</p>}
    {payments.length > 0 && <p className="form-note">Payment entries <strong>{payments.length}</strong></p>}
    <div className="modal-actions"><button type="button" className="button danger-outline" onClick={() => show('invoice-delete', invoice)}>Delete {noun}</button><Action onClick={() => show('invoice', invoice)}>Edit {noun}</Action><Action onClick={() => pdf(invoice)}><ArrowDownToLine size={16} /> Download PDF</Action><Action onClick={() => show('email', invoice)}><Mail size={16} /> Email {noun}</Action>{sale && gap(invoice) > 0 && <Action primary onClick={() => show('payment', invoice)}><CreditCard size={16} /> Record payment</Action>}</div>
  </div></Shell>
}

export function SearchDialog({ data, routes, close, navigate, show }) {
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const matches = (value = '') => value.toLowerCase().includes(search)
  const results = [
    ...routes.filter(([, label]) => matches(label)).map(([id, label, Icon]) => ({ id, label, Icon, action: () => { close(); navigate(id) } })),
    ...(search ? data.assets.filter(asset => matches(asset.name) || matches(asset.sku)).slice(0, 6).map(asset => ({ id: asset.id, label: asset.name, meta: asset.sku, Icon: Package, action: () => show('assetInfo', asset) })) : []),
    ...(search ? [...data.invoices, ...(data.documents || [])].filter(invoice => matches(invoice.number) || matches(invoice.customer.name) || matches(invoice.customer.company)).slice(0, 6).map(invoice => ({ id: invoice.id, label: invoice.number, meta: invoice.customer.name, Icon: FileText, action: () => show('invoiceInfo', invoice) })) : [])
  ]
  return <Shell title="Search workspace" close={close}><div className="modal-content"><label className="filter-search"><Search size={17} /><input autoFocus aria-label="Search workspace" placeholder="Search pages, products or invoices" value={query} onChange={event => setQuery(event.target.value)} /></label><div className="search-results">{results.length ? results.map(({ id, label, meta, Icon, action }) => <button key={id} onClick={action}><Icon size={17} /><span>{label}{meta && <small>{meta}</small>}</span><ChevronRight size={15} /></button>) : <p>No matching pages or records.</p>}</div></div></Shell>
}
