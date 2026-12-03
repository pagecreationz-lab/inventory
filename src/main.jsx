import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, Bell, Boxes, ChartNoAxesCombined, ChevronRight, CircleAlert, CircleHelp, CreditCard, Eye, EyeOff, FileText, LayoutDashboard, LogOut, Menu, Package, Paintbrush, Pencil, Search, ShieldCheck, Tags, Users, X } from 'lucide-react'
import { ActivityPage, Dashboard, WorkspacePage } from './pages'
import { Dialog, SearchDialog } from './dialogs'
import { defaultBrand, logoMime, readableAccent, visibleBrandName } from '../shared/branding'
import { invoiceFilename, postsSale } from '../shared/invoice'
import './style.css'

const routes = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['assets', 'Assets', Package],
  ['categories', 'Categories', Tags],
  ['users', 'Users', Users],
  ['invoices', 'Invoices', FileText],
  ['collections', 'Invoice Collections', CreditCard],
  ['reports', 'Reports', ChartNoAxesCombined],
  ['activity', 'Activity logs', Activity]
]
const currentRoute = () => routes.some(([id]) => id === location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard'
const workspacePath = '/workspace'
const loginPath = '/login'

export async function request(path, token, options = {}) {
  const response = await fetch('/api' + path, {
    ...options,
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(options.body ? { 'Content-Type': 'application/json' } : {}) }
  })
  if (!response.ok) throw Object.assign(new Error((await response.json().catch(() => ({}))).error || 'The workspace could not be reached.'), { status: response.status })
  return response
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: filename })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

function App() {
  const [route, setRoute] = useState(currentRoute)
  const [config, setConfig] = useState(null)
  const [auth, setAuth] = useState(null)
  const [token, setToken] = useState(null)
  const [screen, setScreen] = useState('loading')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const [openMenu, setOpenMenu] = useState(false)
  const [panel, setPanel] = useState('')
  const [assetFilter, setAssetFilter] = useState('')
  const readSequence = useRef(0)
  const admin = data?.actor.role === 'Super admin'
  const visibleRoutes = routes.filter(([id]) => id !== 'activity' || admin)
  const activeRoute = route === 'activity' && !admin ? 'dashboard' : route
  const [, routeLabel] = visibleRoutes.find(([id]) => id === activeRoute)
  const brand = data?.branding || config?.branding || defaultBrand

  useEffect(() => {
    let subscription
    let active = true
    request('/config').then(async response => {
      const value = await response.json()
      if (!active) return
      setConfig(value)
      let client
      let accessToken
      if (!value.demo) {
        const { createClient } = await import('@supabase/supabase-js')
        if (!active) return
        client = createClient(value.url, value.key, { auth: { storageKey: 'revampfy-auth' } })
        setAuth(client)
        const { data: { session } } = await client.auth.getSession()
        if (!active) return
        accessToken = session?.access_token
        subscription = client.auth.onAuthStateChange((event, next) => {
          if (event === 'TOKEN_REFRESHED') setToken(next.access_token)
          if (event === 'SIGNED_OUT') openLogin()
        }).data.subscription
      }
      try {
        const data = await request('/workspace', accessToken).then(result => result.json())
        if (active) openWorkspace(data, accessToken)
      } catch (err) {
        if (err.status !== 401 && err.status !== 403) throw err
        if (accessToken) await client.auth.signOut({ scope: 'local' })
        if (active) openLogin(err.status === 403 ? err.message : '')
      }
    }).catch(err => { if (active) { setError(err.message); setScreen('error') } })
    return () => { active = false; subscription?.unsubscribe() }
  }, [])

  function openWorkspace(workspace, accessToken) {
    setData(workspace)
    setToken(accessToken)
    setError('')
    setScreen('workspace')
    history.replaceState(null, '', workspacePath + location.hash)
  }

  function openLogin(message = '') {
    readSequence.current++
    setData(null)
    setToken(null)
    setDialog(null)
    setPanel('')
    setError(message)
    setScreen('login')
    history.replaceState(null, '', loginPath + location.hash)
  }

  async function refresh() {
    const sequence = ++readSequence.current
    let response
    try { response = await request('/workspace', token) }
    catch (err) {
      if (sequence === readSequence.current && [401, 403].includes(err.status)) openLogin(err.message)
      throw err
    }
    const workspace = await response.json()
    if (sequence !== readSequence.current) return
    if (data?.actor.role !== workspace.actor.role) setDialog(null)
    setData(workspace)
    setConfig(current => ({ ...current, branding: workspace.branding }))
  }

  useEffect(() => {
    if (screen !== 'workspace') return
    const sync = () => {
      if (document.visibilityState === 'visible') refresh().catch(() => {})
    }
    const timer = window.setInterval(sync, 15000)
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
      readSequence.current++
    }
  }, [screen, token, data?.actor.role])

  useEffect(() => {
    const title = screen === 'login' ? 'Sign In' : brand.workspace
    document.title = [visibleBrandName(brand.name), title].filter(Boolean).join(' — ')
    document.documentElement.style.setProperty('--brand-accent', brand.accent)
    document.documentElement.style.setProperty('--accent-strong', readableAccent(brand.accent))
    const favicon = document.querySelector('link[rel="icon"]')
    favicon.type = logoMime(brand.logo) || 'image/svg+xml'
    favicon.href = brand.logo || '/revampfy-mark.svg'
  }, [brand, screen])

  useEffect(() => {
    function onHash() { setRoute(currentRoute()); setOpenMenu(false); setPanel('') }
    function shortcut(event) {
      if (screen === 'workspace' && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setDialog({ type: 'search' })
      }
      if (event.key === 'Escape') { setPanel(''); setOpenMenu(false) }
    }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('keydown', shortcut)
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener('keydown', shortcut) }
  }, [screen])

  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(''), 4200)
    return () => clearTimeout(timeout)
  }, [notice])

  function navigate(next, filter = '') {
    setAssetFilter(filter)
    setRoute(next)
    location.hash = next
    setOpenMenu(false)
    setPanel('')
    window.scrollTo(0, 0)
  }
  const show = (type, item, inventoryScope) => { setPanel(''); setDialog({ type, item, inventoryScope }) }
  const close = () => setDialog(null)
  function trackActivity(event, accessToken = token) {
    return request('/activity/portal', accessToken, { method: 'POST', body: JSON.stringify({ event }) }).catch(() => {})
  }
  const loadActivity = useCallback(async page => {
    const response = await request('/activity?page=' + page, token)
    return response.json()
  }, [token])

  async function signIn(values) {
    let accessToken
    if (auth) {
      const { data, error } = await auth.auth.signInWithPassword(values)
      if (error) throw error
      accessToken = data.session?.access_token
    } else {
      await request('/auth/login', null, { method: 'POST', body: JSON.stringify(values) })
    }
    try {
      const workspace = await request('/workspace', accessToken).then(response => response.json())
      if (auth) await trackActivity('sign-in', accessToken)
      openWorkspace(workspace, accessToken)
    } catch (err) {
      if (auth) await auth.auth.signOut({ scope: 'local' })
      throw err
    }
  }

  async function signOut() {
    try {
      if (auth) {
        await trackActivity('sign-out', token)
        const { error } = await auth.auth.signOut({ scope: 'local' })
        if (error) throw error
      } else await request('/auth/logout', null, { method: 'POST' })
      openLogin()
    } catch (err) { setNotice(err.message) }
  }

  async function updateProfile({ name, password, currentPassword }) {
    let actor
    if (auth) {
      let accessToken = token
      if (password) {
        const { data: verified, error } = await auth.auth.signInWithPassword({ email: data.actor.email, password: currentPassword })
        if (error) throw error
        accessToken = verified.session.access_token
        setToken(accessToken)
      }
      const { data: updated, error } = await auth.auth.updateUser({
        data: { name }, ...(password ? { password, current_password: currentPassword } : {})
      })
      if (error) throw error
      actor = { ...data.actor, name: updated.user.user_metadata.name }
      await trackActivity(password ? 'password-updated' : 'profile-updated', accessToken)
    } else {
      const response = await request('/profile', null, { method: 'POST', body: JSON.stringify({ name, password, currentPassword }) })
      actor = await response.json()
    }
    setData(current => current ? { ...current, actor } : current)
    close()
    setNotice(password ? 'Profile and password updated.' : 'Profile updated.')
  }

  async function perform(action, values, success) {
    const response = await request('/actions/' + action, token, { method: 'POST', body: JSON.stringify(values) })
    const isInvoice = action === 'invoice'
    const result = isInvoice || typeof success === 'function' ? await response.json() : null
    const message = typeof success === 'function' ? success(result) : success
    if (isInvoice) {
      const list = postsSale(result) ? 'invoices' : 'documents'
      setData(current => {
        if (current?.actor.email !== data.actor.email || current.actor.role !== data.actor.role) return current
        const records = current[list] ?? []
        return {
          ...current,
          [list]: records.some(record => record.id === result.id)
            ? records.map(record => record.id === result.id ? result : record)
            : [result, ...records]
        }
      })
    }
    close()
    setNotice(message)
    void refresh().catch(err => setNotice('Saved. Refresh to reload the workspace. ' + err.message))
  }

  async function pdf(invoice) {
    try {
      const response = await request('/invoices/' + invoice.id + '/pdf', token)
      download(await response.blob(), invoiceFilename(invoice.number))
    } catch (err) { setNotice(err.message) }
  }

  async function prepareLogo(logo) {
    const response = await request('/logo-preview', token, { method: 'POST', body: JSON.stringify({ logo }) })
    return (await response.json()).logo
  }

  async function email(invoice) {
    await request('/invoices/' + invoice.id + '/email', token, { method: 'POST' })
    close()
    setNotice(invoice.number + ' submitted to the email provider.')
    await refresh().catch(err => setNotice('Email submitted. Refresh to reload the workspace. ' + err.message))
  }

  if (screen === 'login') return <Login brand={brand} signIn={signIn} initialError={error} />
  if (screen === 'error') return <div className="loading"><Logo brand={brand} /><h2>Workspace unavailable</h2><p>{error}</p><button className="button primary" onClick={() => location.reload()}>Retry</button></div>
  if (!data) return <div className="loading"><Logo brand={brand} /><p>Loading your workspace…</p></div>
  const alerts = data.assets.filter(asset => asset.stock <= asset.threshold)
  const initials = data.actor.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()

  return <div className="app-shell">
    {openMenu && <button className="sidebar-overlay" onClick={() => setOpenMenu(false)} aria-label="Close menu" />}
    <aside className={'sidebar' + (openMenu ? ' sidebar-open' : '')}>
      <Logo brand={brand} />
      <div className="workspace-switch"><div className="workspace-icon"><Boxes size={18} /></div><div><strong>{brand.workspace}</strong><small>{data.actor.role}</small></div></div>
      <nav aria-label="Main navigation">
        <div className="nav-label">WORKSPACE</div>
        {visibleRoutes.map(([id, label, Icon], index) => <React.Fragment key={id}>
          {index === 4 && <div className="nav-label finance-label">FINANCE</div>}
          <a className={'nav-item' + (activeRoute === id ? ' active' : '')} href={'#' + id} aria-current={activeRoute === id ? 'page' : undefined} onClick={event => { event.preventDefault(); navigate(id) }}><Icon size={18} /><span>{label}</span>{activeRoute === id && <span className="nav-marker" />}</a>
        </React.Fragment>)}
      </nav>
      <div className="sidebar-bottom">
        {data.actor.role === 'Super admin' && <button className="nav-item" onClick={() => show('branding')}><Paintbrush size={18} /> Branding</button>}
        <button className="nav-item help-link" onClick={() => show('help')}><CircleHelp size={18} /> Help & support</button>
        <div className="account">
          <button type="button" className="account-profile" aria-label="Edit my profile" title="Edit my profile" onClick={() => show('profile')}>
            <span className="avatar">{initials}</span><span className="account-name"><strong>{data.actor.name}</strong><small>{data.actor.role}</small></span><Pencil size={14} />
          </button>
          <button className="icon-button" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={17} /></button>
        </div>
      </div>
    </aside>
    <div className="main-shell">
      <header className="topbar">
        <div className="breadcrumb"><button className="icon-button mobile-menu" onClick={() => setOpenMenu(!openMenu)} aria-label="Open navigation"><Menu size={21} /></button><span>Workspace</span><ChevronRight size={14} /><strong>{routeLabel}</strong></div>
        <div className="top-actions">
          <button className="search-button" onClick={() => show('search')}><Search size={16} /><span>Search anything…</span><kbd>Ctrl K</kbd></button>
          <button className="icon-button notification-button" onClick={() => setPanel(panel === 'alerts' ? '' : 'alerts')} aria-label="Stock notifications" aria-expanded={panel === 'alerts'}><Bell size={19} />{alerts.length > 0 && <i />}</button>
          {panel === 'alerts' && <div className="notification-menu"><strong>Stock notifications</strong>{alerts.length ? alerts.slice(0, 5).map(asset => <button key={asset.id} onClick={() => show('assetInfo', asset)}><CircleAlert size={16} /><span>{asset.name}<small>{asset.stock ? asset.stock + ' units remaining' : 'Out of stock'}</small></span></button>) : <p>All stock levels are healthy.</p>}</div>}
        </div>
      </header>
      <main>
        {activeRoute === 'dashboard' ? <Dashboard data={data} navigate={navigate} show={show} />
          : activeRoute === 'activity' ? <ActivityPage load={loadActivity} />
          : <WorkspacePage key={activeRoute} route={activeRoute} data={data} filter={assetFilter} show={show} trackActivity={trackActivity} />}
        <footer>{visibleBrandName(brand.name) && <span>{brand.name}</span>}<span><i /> {brand.workspace}</span></footer>
      </main>
    </div>
    {dialog?.type === 'search' ? <SearchDialog data={data} routes={visibleRoutes} close={close} navigate={navigate} show={show} /> : dialog &&
      <Dialog key={dialog.type + (dialog.item?.id || '')} dialog={dialog} data={data} close={close} show={show} perform={perform} updateProfile={updateProfile} prepareLogo={prepareLogo} pdf={pdf} email={email} emailConfigured={config.emailConfigured} />}
    {notice && <div className="toast" role="status"><Activity size={18} />{notice}<button className="icon-button" onClick={() => setNotice('')} aria-label="Dismiss message"><X size={16} /></button></div>}
  </div>
}

function Logo({ brand }) {
  return <div className="brand">{brand.logo ? <img className="brand-logo" src={brand.logo} alt="Workspace logo" /> : <>
    <span className="brand-icon"><Boxes size={23} strokeWidth={2.1} /></span>
    {visibleBrandName(brand.name) && <span>{brand.name}</span>}
  </>}</div>
}

function Login({ brand, signIn, initialError }) {
  const [error, setError] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [visible, setVisible] = useState(false)
  async function submit(event) {
    event.preventDefault()
    setTouched(true)
    setBusy(true)
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      await signIn({ email: String(form.get('email')).trim().toLowerCase(), password: form.get('password') })
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  const message = error || (!touched && initialError)
  return <div className="portal-entry">
    <div className="entry-main"><Logo brand={brand} />
      <form className="login-card" onSubmit={submit}>
        <span className="metric-icon entry-icon"><ShieldCheck size={22} /></span>
        <h1>Sign in</h1>
        <p>Use your work account to access {brand.workspace}.</p>
        <label>Email<input name="email" type="email" autoComplete="username" placeholder="you@company.com" maxLength={254} required /></label>
        <div className="password-field"><label htmlFor="portal-password">Password</label><input id="portal-password" type={visible ? 'text' : 'password'} name="password" autoComplete="current-password" maxLength={256} required /><button type="button" className="icon-button" onClick={() => setVisible(current => !current)} aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
        {message && <p role="alert" className="error">{message}</p>}
        <button className="button primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <span className="entry-footer">{[visibleBrandName(brand.name), brand.workspace].filter(Boolean).join(' · ')}</span>
    </div>
    <aside className="entry-side">
      <div className="entry-visual" aria-hidden="true"><div className="art-grid" /><div className="crate crate-large"><i /><i /><i /><b /></div><div className="crate crate-small"><i /><i /><i /><b /></div><div className="crate crate-top"><i /><i /><i /><b /></div></div>
      <div className="entry-caption"><h2>{brand.workspace}</h2><p>Track stock, issue invoices, and collect payments from one workspace.</p></div>
    </aside>
  </div>
}

createRoot(document.getElementById('root')).render(<App />)
