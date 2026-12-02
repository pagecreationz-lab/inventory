import sharp from 'sharp'
import { defaultBrand, fitLogo, logoMaxBytes, logoMime } from '../shared/branding.js'

export const logoError = 'Choose a valid PNG or JPG logo up to 300 KB.'

export function brandFor(state) {
  return {
    ...defaultBrand,
    ...(process.env.BUSINESS_NAME ? { businessName: process.env.BUSINESS_NAME.trim() || defaultBrand.businessName } : {}),
    ...state.branding
  }
}

export function validLogo(value) {
  if (value === '') return true
  const mime = logoMime(value)
  if (!mime || value.length > 4 * Math.ceil(logoMaxBytes / 3) + 32) return false
  const encoded = value.slice(value.indexOf(',') + 1)
  if (encoded.length % 4 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(encoded)) return false
  const bytes = Buffer.from(encoded, 'base64')
  if (bytes.length > logoMaxBytes) return false
  return mime === 'image/png'
    ? bytes.length >= 33 && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
    : bytes.length >= 4 && bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
}

export async function prepareLogo(value) {
  if (!value || !validLogo(value)) return null
  const mime = logoMime(value)
  const input = Buffer.from(value.slice(value.indexOf(',') + 1), 'base64')
  const inputMaxEdge = 1024
  try {
    const image = sharp(input, { limitInputPixels: false })
    const metadata = await image.metadata()
    if (metadata.mediaType !== mime || !metadata.width || !metadata.height) return null
    if (Math.max(metadata.width, metadata.height) <= inputMaxEdge && (metadata.orientation ?? 1) === 1 &&
        metadata.depth === 'uchar' && metadata.space !== 'cmyk') {
      await image.raw().toBuffer()
      return value
    }
    function encode(pipeline, size) {
      pipeline.resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
      return (mime === 'image/png' ? pipeline.png({ compressionLevel: 9 }) : pipeline.jpeg({ quality: 92 })).toBuffer()
    }
    let result = await encode(image.autoOrient(), inputMaxEdge)
    for (const size of [720, 500, 320]) {
      if (result.length <= logoMaxBytes) break
      result = await encode(sharp(result), size)
    }
    return result.length <= logoMaxBytes ? 'data:' + mime + ';base64,' + result.toString('base64') : null
  } catch {
    return null
  }
}

export function drawLogo(doc, logo, x, y, percent) {
  if (!logo) return 0
  const image = doc.openImage(Buffer.from(logo.slice(logo.indexOf(',') + 1), 'base64'))
  const size = fitLogo(image.width, image.height, percent)
  doc.image(image, x, y, size)
  return size.height
}
