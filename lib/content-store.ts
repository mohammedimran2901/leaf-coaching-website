import 'server-only'

import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import path from 'path'
import { del, get, head, list, put } from '@vercel/blob'

/**
 * Shared storage helpers for the Leaf content platform.
 *
 * Content JSON is stored in exactly the same way as Tea Stories: Vercel Blob
 * when BLOB_READ_WRITE_TOKEN is configured, otherwise the local `.data/`
 * folder (development only). Images are public files; downloadable documents
 * (paid PDFs and free library files) are private and only ever streamed
 * through a server route after access has been checked.
 */

export type StorageMode = 'blob' | 'local' | 'unavailable'

const blobToken = process.env.BLOB_READ_WRITE_TOKEN
const isVercel = Boolean(process.env.VERCEL)

export const contentStorageMode: StorageMode = blobToken
  ? 'blob'
  : isVercel
    ? 'unavailable'
    : 'local'

export const blobStorageConfigured = Boolean(blobToken)

export class ContentStoreError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = 'ContentStoreError'
    this.status = status
  }
}

export function ensureContentStorage(
  message = 'Content storage is not configured. Connect a Vercel Blob store to this project and redeploy.',
) {
  if (contentStorageMode === 'unavailable') {
    throw new ContentStoreError(message, 503)
  }
}

function privateBlobToken(): string | undefined {
  return process.env.BLOB_PRIVATE_READ_WRITE_TOKEN || blobToken
}

function safeDocumentId(id: string): string {
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, '')
  if (!safe) throw new ContentStoreError('Invalid content id.', 400)
  return safe
}

/* -------------------------------------------------------------------------- */
/* JSON documents                                                             */
/* -------------------------------------------------------------------------- */

async function readLocalDocuments<T>(
  localDir: string,
  normalise: (value: unknown) => T | null,
): Promise<T[]> {
  try {
    const files = await fs.readdir(localDir)
    const documents = await Promise.all(
      files
        .filter((file) => file.endsWith('.json'))
        .map(async (file) => {
          try {
            const content = await fs.readFile(path.join(localDir, file), 'utf8')
            return normalise(JSON.parse(content))
          } catch {
            return null
          }
        }),
    )
    const results: T[] = []
    for (const document of documents) {
      if (document !== null) results.push(document as T)
    }
    return results
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

async function readBlobDocuments<T>(
  prefix: string,
  normalise: (value: unknown) => T | null,
): Promise<T[]> {
  if (!blobToken) return []

  const result = await list({
    prefix,
    limit: 1000,
    token: blobToken,
  })

  const documents = await Promise.all(
    result.blobs
      .filter((blob) => blob.pathname.endsWith('.json'))
      .map(async (blob) => {
        try {
          // The cache-buster makes sure an edited document is visible
          // immediately, even if the Blob CDN had cached the previous version.
          const response = await fetch(`${blob.url}?v=${Date.now()}`, {
            cache: 'no-store',
          })
          if (!response.ok) return null
          return normalise(await response.json())
        } catch {
          return null
        }
      }),
  )

  const results: T[] = []
  for (const document of documents) {
    if (document !== null) results.push(document as T)
  }
  return results
}

export async function readJsonDocuments<T>(
  prefix: string,
  localDir: string,
  normalise: (value: unknown) => T | null,
): Promise<T[]> {
  return blobStorageConfigured
    ? readBlobDocuments(prefix, normalise)
    : readLocalDocuments(localDir, normalise)
}

export async function writeJsonDocument(
  prefix: string,
  localDir: string,
  id: string,
  document: unknown,
): Promise<void> {
  ensureContentStorage()

  const filename = `${safeDocumentId(id)}.json`

  if (blobStorageConfigured && blobToken) {
    await put(`${prefix}${filename}`, JSON.stringify(document, null, 2), {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      cacheControlMaxAge: 60,
      token: blobToken,
    })
    return
  }

  await fs.mkdir(localDir, { recursive: true })
  await fs.writeFile(
    path.join(localDir, filename),
    JSON.stringify(document, null, 2),
    'utf8',
  )
}

export async function deleteJsonDocument(
  prefix: string,
  localDir: string,
  id: string,
): Promise<void> {
  ensureContentStorage()

  const filename = `${safeDocumentId(id)}.json`

  if (blobStorageConfigured && blobToken) {
    try {
      await del(`${prefix}${filename}`, { token: blobToken })
    } catch {
      // A missing document should never block a delete.
    }
    return
  }

  await fs.rm(path.join(localDir, filename), { force: true })
}

/**
 * Keep a timestamped copy of a document whenever it is saved. Revisions are
 * best-effort: a revision failure never blocks the content save itself.
 */
export async function saveRevision(
  collection: string,
  id: string,
  document: unknown,
): Promise<void> {
  try {
    ensureContentStorage()
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const revisionId = `${stamp}-${randomUUID().slice(0, 8)}`
    const prefix = `revisions/${collection}/${safeDocumentId(id)}/`
    const localDir = path.join(process.cwd(), '.data', 'revisions', collection, safeDocumentId(id))
    await writeJsonDocument(prefix, localDir, revisionId, {
      ...(typeof document === 'object' && document !== null ? document : { value: document }),
      _revision: revisionId,
      _savedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('[revisions] could not save revision', { collection, id, error })
  }
}

/* -------------------------------------------------------------------------- */
/* Stored files (images and documents)                                        */
/* -------------------------------------------------------------------------- */

export type FileAccess = 'public' | 'private'

export interface StoredFile {
  storage: 'blob' | 'local'
  /** Blob pathname, or a project-relative path in local mode. */
  pathname: string
  /** Public URL. Only set for public files (images). */
  url: string | null
  /** Filename shown to the customer when they save the file. */
  filename: string
  contentType: string
  size: number
  access: FileAccess
}

export const IMAGE_PREFIX = 'library/images/'
export const DOCUMENT_PREFIX = 'library/files/'
const LOCAL_IMAGE_DIR = path.join(process.cwd(), 'public', 'uploads', 'library', 'images')
const LOCAL_IMAGE_URL = '/uploads/library/images/'
const LOCAL_DOCUMENT_DIR = path.join(process.cwd(), '.data', 'library', 'files')

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
}

const DOCUMENT_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
}

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024
export const MAX_DOCUMENT_BYTES = 60 * 1024 * 1024

function safeFilename(value: string, fallback: string): string {
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim()
    .slice(0, 180)
  return cleaned || fallback
}

function localAbsolute(pathname: string): string {
  const root = process.cwd()
  const resolved = path.resolve(root, pathname)
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new ContentStoreError('Invalid file path.', 400)
  }
  return resolved
}

/**
 * True when a URL points at an image stored by this site (a public Vercel Blob
 * image under `library/images/`, or a local development upload). Content
 * endpoints use this to attach an image returned by /api/v1/media/upload
 * directly, without downloading and storing a second copy.
 */
export function isOwnStoredImageUrl(url: string): boolean {
  const value = url.trim()
  if (!value) return false
  if (value.startsWith(LOCAL_IMAGE_URL)) return true
  try {
    const parsed = new URL(value)
    if (parsed.hostname.endsWith('.public.blob.vercel-storage.com')) {
      return parsed.pathname.startsWith(`/${IMAGE_PREFIX}`)
    }
    if (
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
      parsed.pathname.startsWith(LOCAL_IMAGE_URL)
    ) {
      return true
    }
  } catch {
    // Not an absolute URL; the relative check above already handled it.
  }
  return false
}

export function imageUrlFromLocalPath(pathname: string): string | null {
  const normalised = pathname.replace(/\\/g, '/').replace(/^\.?\//, '')
  if (normalised.startsWith('public/uploads/')) {
    return `/${normalised.slice('public/'.length)}`
  }
  return null
}

export function contentTypeFromExtension(filename: string): string | null {
  const extension = filename.toLowerCase().split('.').pop() ?? ''
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg'
  if (extension === 'png') return 'image/png'
  if (extension === 'webp') return 'image/webp'
  if (extension === 'avif') return 'image/avif'
  if (extension === 'pdf') return 'application/pdf'
  return null
}

export async function savePublicImage(input: {
  bytes: Uint8Array
  contentType: string
  filename: string
}): Promise<StoredFile> {
  ensureContentStorage()

  const extension = IMAGE_TYPES[input.contentType]
  if (!extension) {
    throw new ContentStoreError('Please upload a JPG, PNG, WebP or AVIF image.', 415)
  }
  if (input.bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new ContentStoreError('That image is larger than 8 MB. Please choose a smaller image.', 413)
  }

  const filename = `${randomUUID()}.${extension}`
  const displayName = safeFilename(input.filename, `image.${extension}`)

  if (blobStorageConfigured && blobToken) {
    const blob = await put(`${IMAGE_PREFIX}${filename}`, Buffer.from(input.bytes), {
      access: 'public',
      addRandomSuffix: false,
      contentType: input.contentType,
      cacheControlMaxAge: 31_536_000,
      token: blobToken,
    })
    return {
      storage: 'blob',
      pathname: blob.pathname,
      url: blob.url,
      filename: displayName,
      contentType: input.contentType,
      size: input.bytes.byteLength,
      access: 'public',
    }
  }

  await fs.mkdir(LOCAL_IMAGE_DIR, { recursive: true })
  const relative = path.relative(process.cwd(), path.join(LOCAL_IMAGE_DIR, filename))
  await fs.writeFile(path.join(process.cwd(), relative), input.bytes)
  return {
    storage: 'local',
    pathname: relative,
    url: `${LOCAL_IMAGE_URL}${filename}`,
    filename: displayName,
    contentType: input.contentType,
    size: input.bytes.byteLength,
    access: 'public',
  }
}

/**
 * Paid PDFs and free library downloads are stored privately and only streamed
 * through a server route. If the connected Blob store does not allow private
 * blobs, we fall back to an unguessable random pathname instead of failing the
 * upload — the URL is never exposed to the browser.
 */
export async function savePrivateDocument(input: {
  bytes: Uint8Array
  contentType: string
  filename: string
}): Promise<StoredFile> {
  ensureContentStorage()

  const extension = DOCUMENT_TYPES[input.contentType]
  if (!extension) {
    throw new ContentStoreError('Please upload a PDF file.', 415)
  }
  if (input.bytes.byteLength > MAX_DOCUMENT_BYTES) {
    throw new ContentStoreError('That file is larger than 60 MB. Please choose a smaller file.', 413)
  }

  const filename = `${randomUUID()}.${extension}`
  const displayName = safeFilename(input.filename, `document.${extension}`)

  if (blobStorageConfigured) {
    const token = privateBlobToken()
    try {
      const blob = await put(`${DOCUMENT_PREFIX}${filename}`, Buffer.from(input.bytes), {
        access: 'private',
        addRandomSuffix: false,
        contentType: input.contentType,
        cacheControlMaxAge: 60,
        token,
      })
      return {
        storage: 'blob',
        pathname: blob.pathname,
        url: null,
        filename: displayName,
        contentType: input.contentType,
        size: input.bytes.byteLength,
        access: 'private',
      }
    } catch (error) {
      console.warn(
        '[storage] private blob upload failed; falling back to an unguessable public pathname',
        error,
      )
      const blob = await put(`${DOCUMENT_PREFIX}${filename}`, Buffer.from(input.bytes), {
        access: 'public',
        addRandomSuffix: true,
        contentType: input.contentType,
        cacheControlMaxAge: 60,
        token: blobToken,
      })
      return {
        storage: 'blob',
        pathname: blob.pathname,
        url: null,
        filename: displayName,
        contentType: input.contentType,
        size: input.bytes.byteLength,
        access: 'public',
      }
    }
  }

  await fs.mkdir(LOCAL_DOCUMENT_DIR, { recursive: true })
  const relative = path.relative(process.cwd(), path.join(LOCAL_DOCUMENT_DIR, filename))
  await fs.writeFile(path.join(process.cwd(), relative), input.bytes)
  return {
    storage: 'local',
    pathname: relative,
    url: null,
    filename: displayName,
    contentType: input.contentType,
    size: input.bytes.byteLength,
    access: 'private',
  }
}

export interface StoredFileLocator {
  storage: 'blob' | 'local'
  pathname: string
  access?: FileAccess
}

export async function readStoredFile(
  file: StoredFileLocator,
): Promise<
  | { stream: ReadableStream<Uint8Array>; contentType: string; size: number }
  | { stream: Buffer; contentType: string; size: number }
> {
  ensureContentStorage()

  if (file.storage === 'local') {
    const buffer = await fs.readFile(localAbsolute(file.pathname))
    const detected = contentTypeFromExtension(file.pathname) ?? 'application/octet-stream'
    return { stream: buffer, contentType: detected, size: buffer.byteLength }
  }

  if (!blobToken) {
    throw new ContentStoreError('File storage is not configured.', 503)
  }

  const access = file.access ?? 'private'
  const result = await get(file.pathname, {
    access,
    token: access === 'private' ? privateBlobToken() : blobToken,
    useCache: false,
  })

  if (!result || result.statusCode !== 200) {
    throw new ContentStoreError('File not found.', 404)
  }

  return {
    stream: result.stream,
    contentType: result.blob.contentType ?? 'application/octet-stream',
    size: result.blob.size ?? 0,
  }
}

export async function deleteStoredFile(
  file: Pick<StoredFile, 'storage' | 'pathname' | 'access'>,
): Promise<void> {
  if (!file.pathname) return

  if (file.storage === 'local') {
    try {
      await fs.rm(localAbsolute(file.pathname), { force: true })
    } catch {
      // Deleting a missing local file should never block an edit.
    }
    return
  }

  if (!blobToken) return

  try {
    await del(file.pathname, {
      token: file.access === 'private' ? privateBlobToken() : blobToken,
    })
  } catch {
    // A missing blob should never block an edit.
  }
}

export interface UploadReference {
  storage?: unknown
  pathname?: unknown
  filename?: unknown
  contentType?: unknown
  size?: unknown
  access?: unknown
  url?: unknown
}

/**
 * Validate a file reference sent back by the admin editor after it uploaded
 * directly to Blob (or via the local upload route). The server checks the
 * object really exists and is inside the folders reserved for uploads.
 */
export async function resolveUploadedFile(
  upload: unknown,
  kind: 'image' | 'document',
): Promise<StoredFile | null> {
  if (!upload || typeof upload !== 'object') return null
  const ref = upload as UploadReference
  const storage = ref.storage === 'blob' ? 'blob' : ref.storage === 'local' ? 'local' : null
  const pathname = typeof ref.pathname === 'string' ? ref.pathname.trim() : ''
  const filename = typeof ref.filename === 'string' ? ref.filename : ''

  if (!storage || !pathname) return null

  if (storage === 'local') {
    const allowedImage = pathname.startsWith('public/uploads/library/images/')
    const allowedDocument = pathname.startsWith('.data/library/files/')
    if (kind === 'image' ? !allowedImage : !allowedDocument) return null
    if (pathname.includes('..')) return null

    try {
      const absolute = localAbsolute(pathname)
      const stat = await fs.stat(absolute)
      if (!stat.isFile()) return null
      const contentType = contentTypeFromExtension(pathname)
      if (!contentType) return null
      return {
        storage: 'local',
        pathname,
        url: kind === 'image' ? imageUrlFromLocalPath(pathname) : null,
        filename: safeFilename(filename || path.basename(pathname), path.basename(pathname)),
        contentType,
        size: stat.size,
        access: kind === 'image' ? 'public' : 'private',
      }
    } catch {
      return null
    }
  }

  if (!blobToken) return null

  const requiredPrefix = kind === 'image' ? IMAGE_PREFIX : DOCUMENT_PREFIX
  if (!pathname.startsWith(requiredPrefix)) return null

  try {
    const metadata = await head(pathname, {
      token: ref.access === 'public' ? blobToken : privateBlobToken(),
    })
    const contentType = metadata.contentType ?? contentTypeFromExtension(pathname)
    if (!contentType) return null
    if (kind === 'image' && !IMAGE_TYPES[contentType]) return null
    if (kind === 'document' && !DOCUMENT_TYPES[contentType]) return null

    const access: FileAccess =
      kind === 'image' ? 'public' : ref.access === 'public' ? 'public' : 'private'

    return {
      storage: 'blob',
      pathname,
      url: kind === 'image' ? metadata.url : null,
      filename: safeFilename(filename || path.basename(pathname), path.basename(pathname)),
      contentType,
      size: metadata.size ?? (typeof ref.size === 'number' ? ref.size : 0),
      access,
    }
  } catch {
    return null
  }
}

/* -------------------------------------------------------------------------- */
/* Remote image import (used by the content API)                              */
/* -------------------------------------------------------------------------- */

function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host === '::1' || host === '0.0.0.0') return true
  if (host.endsWith('.local') || host.endsWith('.internal')) return true
  if (/^127\./.test(host) || /^10\./.test(host) || /^169\.254\./.test(host)) return true
  if (/^192\.168\./.test(host)) return true
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true
  return false
}

export async function fetchImageFromUrl(url: string): Promise<{
  bytes: Uint8Array
  contentType: string
  filename: string
}> {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new ContentStoreError('That image URL is not valid.', 400)
  }
  if (parsed.protocol !== 'https:') {
    throw new ContentStoreError('Image URLs must start with https://.', 400)
  }
  if (isPrivateHostname(parsed.hostname)) {
    throw new ContentStoreError('That image URL is not allowed.', 400)
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15_000)

  try {
    const response = await fetch(parsed.toString(), {
      redirect: 'follow',
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!response.ok) {
      throw new ContentStoreError(`We could not download that image (HTTP ${response.status}).`, 400)
    }
    const contentType = (response.headers.get('content-type') || '')
      .split(';')[0]!
      .trim()
      .toLowerCase()
    if (!IMAGE_TYPES[contentType]) {
      throw new ContentStoreError('Image URLs must point to a JPG, PNG, WebP or AVIF image.', 415)
    }
    const declared = Number(response.headers.get('content-length') || '0')
    if (declared && declared > MAX_IMAGE_BYTES) {
      throw new ContentStoreError('That image is larger than 8 MB.', 413)
    }
    const buffer = await response.arrayBuffer()
    if (buffer.byteLength > MAX_IMAGE_BYTES) {
      throw new ContentStoreError('That image is larger than 8 MB.', 413)
    }
    const filename = parsed.pathname.split('/').pop() || `image.${IMAGE_TYPES[contentType]}`
    return { bytes: new Uint8Array(buffer), contentType, filename }
  } catch (error) {
    if (error instanceof ContentStoreError) throw error
    throw new ContentStoreError('We could not download that image. Please try a different URL.', 400)
  } finally {
    clearTimeout(timeout)
  }
}

/* -------------------------------------------------------------------------- */
/* Remote PDF import (used by the content API)                                */
/* -------------------------------------------------------------------------- */

/** Smaller than the 60 MB browser-upload limit so downloads stay quick. */
export const MAX_URL_DOCUMENT_BYTES = 25 * 1024 * 1024

const MAX_REDIRECTS = 5

function hasPdfSignature(bytes: Uint8Array): boolean {
  // A few PDFs start with a BOM or whitespace, so scan the first 1 KB.
  const limit = Math.min(bytes.byteLength, 1024) - 4
  for (let i = 0; i < limit; i += 1) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true
    }
  }
  return false
}

/**
 * Download a PDF from a public HTTPS link (e.g. ChatGPT / Google Drive /
 * Dropbox) so the content API can attach a file without an admin upload.
 * Redirects are followed manually so every hop is checked against private
 * hostnames before we connect.
 */
export async function fetchDocumentFromUrl(url: string): Promise<{
  bytes: Uint8Array
  contentType: string
  filename: string
}> {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new ContentStoreError('That PDF URL is not valid.', 400)
  }
  if (parsed.protocol !== 'https:') {
    throw new ContentStoreError('PDF URLs must start with https://.', 400)
  }
  if (isPrivateHostname(parsed.hostname)) {
    throw new ContentStoreError('That PDF URL is not allowed.', 400)
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 25_000)

  try {
    let current = parsed
    let response: Response | null = null

    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (current.protocol !== 'https:') {
        throw new ContentStoreError('PDF URLs must start with https://.', 400)
      }
      if (isPrivateHostname(current.hostname)) {
        throw new ContentStoreError('That PDF URL is not allowed.', 400)
      }

      const next = await fetch(current.toString(), {
        redirect: 'manual',
        signal: controller.signal,
        cache: 'no-store',
      })

      if (next.status >= 300 && next.status < 400) {
        const location = next.headers.get('location')
        if (!location) break
        try {
          current = new URL(location, current)
        } catch {
          throw new ContentStoreError('That PDF link redirects somewhere invalid.', 400)
        }
        continue
      }

      response = next
      break
    }

    if (!response) {
      throw new ContentStoreError('That PDF link redirects too many times.', 400)
    }

    if (!response.ok) {
      throw new ContentStoreError(
        `We could not download that PDF (HTTP ${response.status}). Check the link is public and try again.`,
        400,
      )
    }

    const declaredType = (response.headers.get('content-type') || '')
      .split(';')[0]!
      .trim()
      .toLowerCase()

    if (declaredType === 'text/html' || declaredType === 'application/xhtml+xml') {
      throw new ContentStoreError(
        'That link opened a web page rather than the PDF. Use a direct-download link — a Dropbox link ending in ?dl=1, or a Google Drive link beginning https://drive.google.com/uc?export=download&id=…',
        415,
      )
    }

    const declared = Number(response.headers.get('content-length') || '0')
    if (declared && declared > MAX_URL_DOCUMENT_BYTES) {
      throw new ContentStoreError(
        'That PDF is larger than 25 MB. Please upload it in the staff room instead.',
        413,
      )
    }

    const buffer = await response.arrayBuffer()
    if (buffer.byteLength > MAX_URL_DOCUMENT_BYTES) {
      throw new ContentStoreError(
        'That PDF is larger than 25 MB. Please upload it in the staff room instead.',
        413,
      )
    }

    const bytes = new Uint8Array(buffer)
    if (!hasPdfSignature(bytes)) {
      throw new ContentStoreError('That link did not return a PDF file.', 415)
    }

    const rawName = parsed.pathname.split('/').filter(Boolean).pop() || ''
    let filename = 'document.pdf'
    try {
      const decoded = decodeURIComponent(rawName)
      if (decoded.toLowerCase().endsWith('.pdf')) filename = decoded
    } catch {
      // keep the fallback filename
    }

    return { bytes, contentType: 'application/pdf', filename }
  } catch (error) {
    if (error instanceof ContentStoreError) throw error
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ContentStoreError('That PDF took too long to download. Please try again.', 400)
    }
    throw new ContentStoreError('We could not download that PDF. Check the link and try again.', 400)
  } finally {
    clearTimeout(timeout)
  }
}




