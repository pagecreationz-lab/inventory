export const defaultBrand = {
  name: 'Revampfy',
  workspace: 'Inventory Workspace',
  businessName: 'Revampfy',
  accent: '#3e51c7',
  logo: '',
  invoiceAddress: '',
  supportEmail: ''
}

export const logoMaxBytes = 300 * 1024
export const minimumLogoScale = 25
export const invoiceBrandModes = { logo: 'Logo', name: 'Brand name' }
export const invoiceBrandNameMax = 80

export function fitLogo(width, height, percent = 100) {
  const scale = Math.min(250 / width, 70 / height, 1) * percent / 100
  return { width: width * scale, height: height * scale }
}

export function logoMime(logo) {
  return typeof logo === 'string' ? /^data:(image\/(?:png|jpeg));base64,/.exec(logo)?.[1] : undefined
}

export function visibleBrandName(value) {
  return value?.trim().toLowerCase() === defaultBrand.name.toLowerCase() ? '' : value
}

export const invoiceStyles = {
  Modern: { serif: false, banner: true, filledTable: true },
  Classic: { serif: true, banner: false, filledTable: true },
  Minimal: { serif: false, banner: false, filledTable: false },
  'GST Tax Invoice': { serif: false, banner: true, filledTable: true }
}

export function readableAccent(color) {
  let channels = color.slice(1).match(/../g).map(channel => parseInt(channel, 16))
  function luminance() {
    return channels.map(channel => {
      const srgb = channel / 255
      return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
    }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0)
  }
  while (luminance() > 0.183) channels = channels.map(channel => Math.floor(channel * 0.9))
  return '#' + channels.map(channel => channel.toString(16).padStart(2, '0')).join('')
}

export function templateAccent(brand) {
  return readableAccent(brand.accent)
}

export function invoiceBrand(brand, invoice) {
  const showName = invoice.brandingMode === 'name'
  return {
    ...brand,
    accent: invoice.accent || brand.accent,
    logo: showName ? '' : invoice.logo ?? brand.logo,
    headerName: showName ? invoice.headerName?.trim() || brand.name : ''
  }
}

export function invoiceBillFrom(brand, invoice) {
  return invoice?.billFrom ?? {
    name: visibleBrandName(brand.businessName) || '',
    address: brand.invoiceAddress || '',
    email: brand.supportEmail || ''
  }
}
