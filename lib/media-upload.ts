import 'server-only'

/**
 * Validation helpers for POST /api/v1/media/upload: the content API accepts
 * ChatGPT-generated images (or any user-supplied picture) and stores them in
 * the same public image bucket the staff room uses.
 *
 * Types are decided by the file's magic bytes, not by what the caller claims,
 * and the size cap stays under Vercel's 4.5 MB function request limit (with
 * room for base64's 33% overhead).
 */

export const MEDIA_IMAGE_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
} as const

export type MediaImageType = keyof typeof MEDIA_IMAGE_TYPES

export const MAX_MEDIA_UPLOAD_BYTES = 3 * 1024 * 1024

export class MediaUploadError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = 'MediaUploadError'
    this.status = status
  }
}

/** Identify a PNG, JPEG or WebP from its leading bytes. */
export function sniffMediaImageType(bytes: Uint8Array): MediaImageType | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png'
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return 'image/webp'
  }

  return null
}

/** Decode a base64 string or a `data:image/png;base64,…` URL. */
export function decodeBase64Media(input: string): {
  bytes: Uint8Array
  declaredType: string
} {
  let payload = input.trim()
  let declaredType = ''

  if (/^data:/i.test(payload)) {
    const comma = payload.indexOf(',')
    if (comma === -1) {
      throw new MediaUploadError('That data URL is not valid.')
    }
    const meta = payload.slice(5, comma)
    if (!/;base64/i.test(meta)) {
      throw new MediaUploadError('Image data URLs must be base64 encoded.')
    }
    declaredType = (meta.split(';')[0] ?? '').trim().toLowerCase()
    payload = payload.slice(comma + 1)
  }

  payload = payload
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')

  if (!payload || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) {
    throw new MediaUploadError('That base64 image data is not valid.')
  }

  const remainder = payload.length % 4
  if (remainder === 1) {
    throw new MediaUploadError('That base64 image data is not valid.')
  }
  if (remainder === 2) payload += '=='
  else if (remainder === 3) payload += '='

  const bytes = new Uint8Array(Buffer.from(payload, 'base64'))
  if (bytes.byteLength === 0) {
    throw new MediaUploadError('The image data was empty.')
  }
  return { bytes, declaredType }
}

/** Check the size and real file type; returns the sniffed content type. */
export function validateMediaImage(bytes: Uint8Array, declaredType = ''): MediaImageType {
  if (bytes.byteLength === 0) {
    throw new MediaUploadError('The image file was empty.')
  }
  if (bytes.byteLength > MAX_MEDIA_UPLOAD_BYTES) {
    const size = (bytes.byteLength / (1024 * 1024)).toFixed(1)
    throw new MediaUploadError(
      `That image is ${size} MB — the limit is 3 MB. Please make it smaller, or upload it in the staff room.`,
      413,
    )
  }

  const sniffed = sniffMediaImageType(bytes)
  if (!sniffed) {
    const hint = declaredType ? ` (${declaredType})` : ''
    throw new MediaUploadError(
      `That file${hint} is not a PNG, JPEG or WebP image.`,
      415,
    )
  }
  return sniffed
}
