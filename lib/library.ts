import 'server-only'

import path from 'path'
import { randomUUID } from 'crypto'
import {
  ContentStoreError,
  contentStorageMode,
  deleteJsonDocument,
  deleteStoredFile,
  ensureContentStorage,
  fetchDocumentFromUrl,
  fetchImageFromUrl,
  isOwnStoredImageUrl,
  readJsonDocuments,
  resolveUploadedFile,
  savePrivateDocument,
  savePublicImage,
  saveRevision,
  writeJsonDocument,
} from './content-store'
import { buildWorkbookPdf } from './pdf-document'
import { getAllTeaStories } from './tea-stories'
import { excerptFromBody, slugifyTeaStory, todayAsDateInput } from './tea-story-utils'
import {
  RESOURCE_KINDS,
  type CollectionInput,
  type LibraryCollection,
  type LibraryResource,
  type ResourceAccess,
  type ResourceImage,
  type ResourceInput,
  type ResourceKind,
  type ResourceStatus,
  type ResourceUploads,
  type StoredFile,
} from './library-types'

export * from './library-types'

export const RESOURCE_PREFIX = 'library/resources/'
export const COLLECTION_PREFIX = 'library/collections/'
const LOCAL_RESOURCES_DIR = path.join(process.cwd(), '.data', 'library', 'resources')
const LOCAL_COLLECTIONS_DIR = path.join(process.cwd(), '.data', 'library', 'collections')

export const libraryStorageMode = contentStorageMode

export class LibraryError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = 'LibraryError'
    this.status = status
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function stringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((entry) => text(entry).trim()).filter(Boolean)
  }
  if (typeof value === 'string') {
    return value
      .split(/[,\n]/)
      .map((entry) => entry.trim())
      .filter(Boolean)
  }
  return []
}

/* -------------------------------------------------------------------------- */
/* Normalisers                                                                */
/* -------------------------------------------------------------------------- */

function normaliseKind(value: unknown): ResourceKind {
  return RESOURCE_KINDS.some((entry) => entry.id === value)
    ? (value as ResourceKind)
    : 'other'
}

function normaliseImage(value: unknown): ResourceImage | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as { src?: unknown; alt?: unknown }
  if (typeof raw.src !== 'string' || !raw.src) return null
  return { src: raw.src, alt: typeof raw.alt === 'string' ? raw.alt : '' }
}

function normaliseStoredFile(value: unknown): StoredFile | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (raw.storage !== 'blob' && raw.storage !== 'local') return null
  if (typeof raw.pathname !== 'string' || !raw.pathname) return null
  return {
    storage: raw.storage,
    pathname: raw.pathname,
    url: typeof raw.url === 'string' ? raw.url : null,
    filename: typeof raw.filename === 'string' ? raw.filename : path.basename(raw.pathname),
    contentType: typeof raw.contentType === 'string' ? raw.contentType : 'application/pdf',
    size: typeof raw.size === 'number' ? raw.size : 0,
    access: raw.access === 'public' ? 'public' : 'private',
  }
}

function normaliseResource(value: unknown): LibraryResource | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (typeof raw.id !== 'string' || typeof raw.slug !== 'string' || typeof raw.title !== 'string') {
    return null
  }
  const now = new Date().toISOString()
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : now
  const description = typeof raw.description === 'string' ? raw.description : ''
  return {
    id: raw.id,
    slug: raw.slug,
    title: raw.title,
    subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : '',
    summary: typeof raw.summary === 'string' ? raw.summary : excerptFromBody(description),
    description,
    kind: normaliseKind(raw.kind),
    access: raw.access === 'paid' ? 'paid' : 'free',
    price: typeof raw.price === 'number' ? raw.price : null,
    compareAtPrice: typeof raw.compareAtPrice === 'number' ? raw.compareAtPrice : null,
    saleLabel: typeof raw.saleLabel === 'string' ? raw.saleLabel : '',
    badge: typeof raw.badge === 'string' ? raw.badge : '',
    meta: typeof raw.meta === 'string' ? raw.meta : '',
    coverImage: normaliseImage(raw.coverImage),
    collectionIds: stringList(raw.collectionIds),
    tags: stringList(raw.tags),
    file: normaliseStoredFile(raw.file),
    previewFile: normaliseStoredFile(raw.previewFile),
    previewLabel: typeof raw.previewLabel === 'string' ? raw.previewLabel : '',
    previewPages: typeof raw.previewPages === 'number' ? raw.previewPages : null,
    externalUrl: typeof raw.externalUrl === 'string' ? raw.externalUrl : '',
    featured: raw.featured === true,
    status: raw.status === 'published' ? 'published' : 'draft',
    publishedAt:
      typeof raw.publishedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.publishedAt)
        ? raw.publishedAt
        : todayAsDateInput(),
    createdAt,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : createdAt,
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
  }
}

function normaliseCollection(value: unknown): LibraryCollection | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (typeof raw.id !== 'string' || typeof raw.slug !== 'string' || typeof raw.title !== 'string') {
    return null
  }
  const now = new Date().toISOString()
  return {
    id: raw.id,
    slug: raw.slug,
    title: raw.title,
    description: typeof raw.description === 'string' ? raw.description : '',
    coverImage: normaliseImage(raw.coverImage),
    order: typeof raw.order === 'number' ? raw.order : 0,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
  }
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                 */
/* -------------------------------------------------------------------------- */

function parsePrice(value: unknown, label: string): number | null {
  if (value === null || value === undefined || value === '') return null
  const cleaned =
    typeof value === 'number' ? value : Number(String(value).replace(/[£,\s]/g, ''))
  if (!Number.isFinite(cleaned) || cleaned < 0 || cleaned > 10_000) {
    throw new LibraryError(`${label} must be a number between 0 and 10,000.`)
  }
  return Math.round(cleaned * 100) / 100
}

function parseOptionalCount(value: unknown, label: string): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 2000) {
    throw new LibraryError(`${label} must be a whole number of pages.`)
  }
  return parsed
}

function dedupe(values: string[]): string[] {
  return Array.from(new Set(values))
}

export interface ValidatedResource {
  title: string
  slug: string
  subtitle: string
  summary: string
  description: string
  kind: ResourceKind
  access: ResourceAccess
  price: number | null
  compareAtPrice: number | null
  saleLabel: string
  badge: string
  meta: string
  collectionIds: string[]
  tags: string[]
  externalUrl: string
  featured: boolean
  status: ResourceStatus
  publishedAt: string
  coverAlt: string
  previewLabel: string
  previewPages: number | null
}

export function validateResourceInput(input: ResourceInput): ValidatedResource {
  const title = text(input.title).trim()
  const description = text(input.description).trim()
  const summaryRaw = text(input.summary).trim()

  if (title.length < 2 || title.length > 140) {
    throw new LibraryError('Please give the resource a title between 2 and 140 characters.')
  }
  if (description.length < 10) {
    throw new LibraryError('Please write at least 10 characters for the description.')
  }
  if (description.length > 60_000) {
    throw new LibraryError('That description is too long. Please keep it under 60,000 characters.')
  }
  if (summaryRaw.length > 320) {
    throw new LibraryError('Please keep the short summary under 320 characters.')
  }

  const kind: ResourceKind = RESOURCE_KINDS.some((entry) => entry.id === input.kind)
    ? (input.kind as ResourceKind)
    : 'booklet'
  const access: ResourceAccess = input.access === 'paid' ? 'paid' : 'free'
  let price = parsePrice(input.price, 'Price')
  if (access === 'paid') {
    if (price === null || price <= 0) {
      throw new LibraryError('A paid resource needs a price greater than zero.')
    }
  } else {
    price = null
  }

  let compareAtPrice = parsePrice(input.compareAtPrice, 'Compare-at price')
  if (compareAtPrice !== null && (price === null || compareAtPrice <= price)) {
    compareAtPrice = null
  }

  const saleLabel = text(input.saleLabel).trim().slice(0, 40)
  const badge = text(input.badge).trim().slice(0, 40)
  const meta = text(input.meta).trim().slice(0, 120)
  const previewLabel = text(input.previewLabel).trim().slice(0, 80) || 'Read a free preview'
  const previewPages = parseOptionalCount(input.previewPages, 'Preview pages')

  const externalUrl = text(input.externalUrl).trim()
  if (externalUrl) {
    let parsed: URL
    try {
      parsed = new URL(externalUrl)
    } catch {
      throw new LibraryError('The external link is not a valid URL.')
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new LibraryError('The external link must start with http:// or https://.')
    }
    if (externalUrl.length > 600) {
      throw new LibraryError('The external link is too long.')
    }
  }

  const publishedAt = /^\d{4}-\d{2}-\d{2}$/.test(text(input.publishedAt))
    ? text(input.publishedAt)
    : todayAsDateInput()
  if (Number.isNaN(new Date(`${publishedAt}T12:00:00`).getTime())) {
    throw new LibraryError('Please choose a valid publish date.')
  }

  const tags = dedupe(stringList(input.tags).map((tag) => tag.slice(0, 40))).slice(0, 20)
  const collectionIds = dedupe(stringList(input.collectionIds)).slice(0, 20)

  return {
    title,
    slug: slugifyTeaStory(text(input.slug).trim() || title) || 'resource',
    subtitle: text(input.subtitle).trim().slice(0, 200),
    summary: summaryRaw || excerptFromBody(description, 220),
    description,
    kind,
    access,
    price,
    compareAtPrice,
    saleLabel,
    badge,
    meta: meta || 'Digital PDF · instant download',
    collectionIds,
    tags,
    externalUrl,
    featured: input.featured === true,
    status: input.status === 'published' ? 'published' : 'draft',
    publishedAt,
    coverAlt: text(input.coverAlt).trim().slice(0, 200) || title,
    previewLabel,
    previewPages,
  }
}

/* -------------------------------------------------------------------------- */
/* Reading                                                                    */
/* -------------------------------------------------------------------------- */

export async function getAllResources(
  options: { includeDeleted?: boolean } = {},
): Promise<LibraryResource[]> {
  const resources = await readJsonDocuments(
    RESOURCE_PREFIX,
    LOCAL_RESOURCES_DIR,
    normaliseResource,
  )
  const filtered = options.includeDeleted
    ? resources
    : resources.filter((resource) => !resource.deletedAt)

  return filtered.sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1
    const byDate = b.publishedAt.localeCompare(a.publishedAt)
    return byDate !== 0 ? byDate : b.createdAt.localeCompare(a.createdAt)
  })
}

export async function getPublishedResources(): Promise<LibraryResource[]> {
  return (await getAllResources()).filter((resource) => resource.status === 'published')
}

export async function getResourceBySlug(slug: string): Promise<LibraryResource | null> {
  const resources = await getAllResources()
  return (
    resources.find(
      (resource) => resource.slug === slug && resource.status === 'published',
    ) ?? null
  )
}

export async function getResourceById(
  id: string,
  options: { includeDeleted?: boolean } = {},
): Promise<LibraryResource | null> {
  const resources = await readJsonDocuments(
    RESOURCE_PREFIX,
    LOCAL_RESOURCES_DIR,
    normaliseResource,
  )
  const resource = resources.find((entry) => entry.id === id) ?? null
  if (!resource) return null
  if (resource.deletedAt && !options.includeDeleted) return null
  return resource
}

export async function getPublishedResourceById(id: string): Promise<LibraryResource | null> {
  const resource = await getResourceById(id)
  return resource && resource.status === 'published' ? resource : null
}

export async function getAllCollections(): Promise<LibraryCollection[]> {
  const collections = await readJsonDocuments(
    COLLECTION_PREFIX,
    LOCAL_COLLECTIONS_DIR,
    normaliseCollection,
  )
  return collections.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order
    return a.title.localeCompare(b.title)
  })
}

export async function getCollectionBySlug(slug: string): Promise<LibraryCollection | null> {
  return (await getAllCollections()).find((collection) => collection.slug === slug) ?? null
}

export async function getCollectionById(id: string): Promise<LibraryCollection | null> {
  return (await getAllCollections()).find((collection) => collection.id === id) ?? null
}

export function uniqueResourceSlug(
  requestedSlug: string,
  resources: LibraryResource[],
  currentId?: string,
): string {
  const base = slugifyTeaStory(requestedSlug) || 'resource'
  const used = new Set(
    resources
      .filter((resource) => resource.id !== currentId)
      .map((resource) => resource.slug),
  )
  if (!used.has(base)) return base

  let suffix = 2
  while (used.has(`${base}-${suffix}`)) suffix += 1
  return `${base}-${suffix}`
}

export function uniqueCollectionSlug(
  requestedSlug: string,
  collections: LibraryCollection[],
  currentId?: string,
): string {
  const base = slugifyTeaStory(requestedSlug) || 'collection'
  const used = new Set(
    collections
      .filter((collection) => collection.id !== currentId)
      .map((collection) => collection.slug),
  )
  if (!used.has(base)) return base

  let suffix = 2
  while (used.has(`${base}-${suffix}`)) suffix += 1
  return `${base}-${suffix}`
}

export async function saveResourceRecord(resource: LibraryResource): Promise<void> {
  await writeJsonDocument(RESOURCE_PREFIX, LOCAL_RESOURCES_DIR, resource.id, resource)
}

export async function saveCollectionRecord(collection: LibraryCollection): Promise<void> {
  await writeJsonDocument(COLLECTION_PREFIX, LOCAL_COLLECTIONS_DIR, collection.id, collection)
}

/* -------------------------------------------------------------------------- */
/* Upload helpers                                                             */
/* -------------------------------------------------------------------------- */

function coverLocator(
  src: string,
): { storage: 'blob' | 'local'; pathname: string; access: 'public' } | null {
  if (src.startsWith('/uploads/')) {
    return { storage: 'local', pathname: `public${src}`, access: 'public' }
  }
  try {
    const url = new URL(src)
    if (url.hostname.endsWith('.public.blob.vercel-storage.com')) {
      return { storage: 'blob', pathname: url.pathname.replace(/^\//, ''), access: 'public' }
    }
  } catch {
    // Not a URL we own; leave it alone.
  }
  return null
}

async function deleteCoverBySrc(src: string | undefined): Promise<void> {
  if (!src) return
  const locator = coverLocator(src)
  if (locator) await deleteStoredFile(locator)
}

/** True when another resource, collection or Tea Story still uses this image. */
async function coverInUseElsewhere(
  src: string,
  ignore: { resourceId?: string; collectionId?: string },
): Promise<boolean> {
  try {
    const [resources, collections, stories] = await Promise.all([
      getAllResources({ includeDeleted: true }),
      getAllCollections(),
      getAllTeaStories(),
    ])
    if (
      resources.some(
        (resource) => resource.id !== ignore.resourceId && resource.coverImage?.src === src,
      )
    ) {
      return true
    }
    if (
      collections.some(
        (collection) => collection.id !== ignore.collectionId && collection.coverImage?.src === src,
      )
    ) {
      return true
    }
    return stories.some((story) => story.imageUrl === src)
  } catch {
    // If the check fails, err on the side of keeping the image.
    return true
  }
}

/** Remove a cover that is no longer referenced anywhere (e.g. an adopted upload). */
async function deleteCoverIfUnused(
  src: string | undefined,
  ignore: { resourceId?: string; collectionId?: string },
): Promise<void> {
  if (!src) return
  if (await coverInUseElsewhere(src, ignore)) return
  await deleteCoverBySrc(src)
}

async function resolveCoverUpload(
  uploads: ResourceUploads,
  alt: string,
): Promise<ResourceImage | null | undefined> {
  if (uploads.removeCover) return null

  if (typeof uploads.coverImageUrl === 'string' && uploads.coverImageUrl.trim()) {
    const url = uploads.coverImageUrl.trim()
    // An image returned by /api/v1/media/upload is already in our own storage —
    // use it as-is instead of downloading and storing a second copy.
    if (isOwnStoredImageUrl(url)) {
      return { src: url, alt }
    }
    const downloaded = await fetchImageFromUrl(url)
    const saved = await savePublicImage(downloaded)
    if (!saved.url) throw new LibraryError('The cover image could not be saved.')
    return { src: saved.url, alt }
  }

  if (uploads.cover) {
    const saved = await resolveUploadedFile(uploads.cover, 'image')
    if (!saved || !saved.url) {
      throw new LibraryError('The cover image upload could not be verified. Please try again.')
    }
    return { src: saved.url, alt }
  }

  return undefined
}

async function resolveDocumentUpload(
  upload: unknown,
  label: string,
): Promise<StoredFile | null> {
  if (!upload) return null
  const saved = await resolveUploadedFile(upload, 'document')
  if (!saved) {
    throw new LibraryError(`${label} could not be verified. Please upload the PDF again.`)
  }
  return saved
}

/**
 * A document can arrive as a pre-uploaded file reference (staff room) or as a
 * public https link that we download (content API). A direct upload always
 * wins when both are present.
 */
async function resolveDocumentSource(
  upload: unknown,
  url: string | null | undefined,
  label: string,
): Promise<StoredFile | null> {
  if (upload) return resolveDocumentUpload(upload, label)
  if (typeof url === 'string' && url.trim()) {
    const downloaded = await fetchDocumentFromUrl(url.trim())
    const saved = await savePrivateDocument(downloaded)
    if (!saved) throw new LibraryError(`${label} could not be saved. Please try again.`)
    return saved
  }
  return null
}

const MIN_PDF_CONTENT = 40
const MAX_PDF_CONTENT = 60_000

/**
 * Typeset a PDF from text written by ChatGPT (content API `pdfContent`) and
 * store it privately — the same way an uploaded PDF is stored.
 */
async function buildGeneratedPdf(
  meta: { title: string; subtitle: string; slug: string },
  content: string,
): Promise<StoredFile> {
  const text = content.replace(/\r\n/g, '\n').trim()
  if (text.length < MIN_PDF_CONTENT) {
    throw new LibraryError(
      'The PDF content is too short — write a little more text (at least 40 characters).',
    )
  }
  if (text.length > MAX_PDF_CONTENT) {
    throw new LibraryError(
      'The PDF content is too long (maximum 60,000 characters). Split it into two resources.',
    )
  }

  const bytes = await buildWorkbookPdf({
    title: meta.title,
    subtitle: meta.subtitle,
    content: text,
  })

  return savePrivateDocument({
    bytes,
    contentType: 'application/pdf',
    filename: `${meta.slug}.pdf`,
  })
}

function assertPublishable(resource: {
  access: ResourceAccess
  status: ResourceStatus
  file: StoredFile | null
  externalUrl: string
}): void {
  if (resource.status !== 'published') return
  if (resource.access === 'paid') {
    if (!resource.file) {
      throw new LibraryError('Add the PDF file before publishing a paid resource.')
    }
    return
  }
  if (!resource.file && !resource.externalUrl) {
    throw new LibraryError(
      'Add a file (or an external link) before publishing this free resource.',
    )
  }
}

async function validCollectionIds(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return []
  const collections = await getAllCollections()
  const known = new Set(collections.map((collection) => collection.id))
  return ids.filter((id) => known.has(id))
}

/* -------------------------------------------------------------------------- */
/* Resource CRUD                                                              */
/* -------------------------------------------------------------------------- */

export async function createResource(
  input: ResourceInput,
  uploads: ResourceUploads = {},
): Promise<LibraryResource> {
  ensureContentStorage()

  const all = await getAllResources({ includeDeleted: true })
  const validated = validateResourceInput(input)
  const slug = uniqueResourceSlug(validated.slug, all)
  const id = randomUUID()
  const now = new Date().toISOString()

  const file =
    (await resolveDocumentSource(uploads.file, uploads.fileUrl, 'The resource file')) ??
    (uploads.pdfContent
      ? await buildGeneratedPdf(
          { title: validated.title, subtitle: validated.subtitle, slug },
          uploads.pdfContent,
        )
      : null)
  const previewFile = await resolveDocumentSource(
    uploads.preview,
    uploads.previewFileUrl,
    'The preview file',
  )
  const coverImage = await resolveCoverUpload(uploads, validated.coverAlt)

  assertPublishable({
    access: validated.access,
    status: validated.status,
    file,
    externalUrl: validated.externalUrl,
  })

  const collectionIds = await validCollectionIds(validated.collectionIds)

  const resource: LibraryResource = {
    id,
    slug,
    title: validated.title,
    subtitle: validated.subtitle,
    summary: validated.summary,
    description: validated.description,
    kind: validated.kind,
    access: validated.access,
    price: validated.price,
    compareAtPrice: validated.compareAtPrice,
    saleLabel: validated.saleLabel,
    badge: validated.badge,
    meta: validated.meta,
    coverImage: coverImage ?? null,
    collectionIds,
    tags: validated.tags,
    file,
    previewFile,
    previewLabel: validated.previewLabel,
    previewPages: validated.previewPages,
    externalUrl: validated.externalUrl,
    featured: validated.featured,
    status: validated.status,
    publishedAt: validated.publishedAt,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }

  await saveResourceRecord(resource)
  await saveRevision('resources', resource.id, resource)
  return resource
}

export async function updateResource(
  existing: LibraryResource,
  input: ResourceInput,
  uploads: ResourceUploads = {},
): Promise<LibraryResource> {
  ensureContentStorage()

  const all = await getAllResources({ includeDeleted: true })
  const validated = validateResourceInput({
    title: input.title ?? existing.title,
    slug: input.slug ?? existing.slug,
    subtitle: input.subtitle ?? existing.subtitle,
    summary: input.summary ?? existing.summary,
    description: input.description ?? existing.description,
    kind: input.kind ?? existing.kind,
    access: input.access ?? existing.access,
    price: input.price !== undefined ? input.price : existing.price,
    compareAtPrice:
      input.compareAtPrice !== undefined ? input.compareAtPrice : existing.compareAtPrice,
    saleLabel: input.saleLabel ?? existing.saleLabel,
    badge: input.badge ?? existing.badge,
    meta: input.meta ?? existing.meta,
    collectionIds: input.collectionIds ?? existing.collectionIds,
    tags: input.tags ?? existing.tags,
    externalUrl: input.externalUrl ?? existing.externalUrl,
    featured: input.featured !== undefined ? input.featured : existing.featured,
    status: input.status ?? existing.status,
    publishedAt: input.publishedAt ?? existing.publishedAt,
    coverAlt: input.coverAlt ?? existing.coverImage?.alt ?? existing.title,
    previewLabel: input.previewLabel ?? existing.previewLabel,
    previewPages:
      input.previewPages !== undefined ? input.previewPages : existing.previewPages,
  })
  const slug = uniqueResourceSlug(validated.slug, all, existing.id)

  let coverImage = existing.coverImage
  if (uploads.removeCover) {
    coverImage = null
  } else if (uploads.cover || uploads.coverImageUrl) {
    coverImage = (await resolveCoverUpload(uploads, validated.coverAlt)) ?? null
  } else if (coverImage) {
    coverImage = { ...coverImage, alt: validated.coverAlt }
  }

  let file = existing.file
  if (uploads.removeFile) {
    file = null
  } else if (uploads.file || uploads.fileUrl || uploads.pdfContent) {
    file =
      (await resolveDocumentSource(uploads.file, uploads.fileUrl, 'The resource file')) ??
      (uploads.pdfContent
        ? await buildGeneratedPdf(
            { title: validated.title, subtitle: validated.subtitle, slug },
            uploads.pdfContent,
          )
        : null)
  }

  let previewFile = existing.previewFile
  if (uploads.removePreview) {
    previewFile = null
  } else if (uploads.preview || uploads.previewFileUrl) {
    previewFile = await resolveDocumentSource(
      uploads.preview,
      uploads.previewFileUrl,
      'The preview file',
    )
  }

  assertPublishable({
    access: validated.access,
    status: validated.status,
    file,
    externalUrl: validated.externalUrl,
  })

  const collectionIds = await validCollectionIds(validated.collectionIds)

  const updated: LibraryResource = {
    ...existing,
    slug,
    title: validated.title,
    subtitle: validated.subtitle,
    summary: validated.summary,
    description: validated.description,
    kind: validated.kind,
    access: validated.access,
    price: validated.price,
    compareAtPrice: validated.compareAtPrice,
    saleLabel: validated.saleLabel,
    badge: validated.badge,
    meta: validated.meta,
    coverImage,
    collectionIds,
    tags: validated.tags,
    file,
    previewFile,
    previewLabel: validated.previewLabel,
    previewPages: validated.previewPages,
    externalUrl: validated.externalUrl,
    featured: validated.featured,
    status: validated.status,
    publishedAt: validated.publishedAt,
    updatedAt: new Date().toISOString(),
    deletedAt: null,
  }

  await saveResourceRecord(updated)
  await saveRevision('resources', updated.id, updated)

  // Tidy up replaced media only after the new record has saved successfully.
  if (existing.coverImage && existing.coverImage.src !== updated.coverImage?.src) {
    await deleteCoverIfUnused(existing.coverImage.src, { resourceId: updated.id })
  }
  if (existing.file && existing.file.pathname !== updated.file?.pathname) {
    await deleteStoredFile(existing.file)
  }
  if (existing.previewFile && existing.previewFile.pathname !== updated.previewFile?.pathname) {
    await deleteStoredFile(existing.previewFile)
  }

  return updated
}

export async function deleteResource(resource: LibraryResource): Promise<void> {
  ensureContentStorage()
  const updated: LibraryResource = {
    ...resource,
    status: 'draft',
    deletedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  await saveResourceRecord(updated)
  await saveRevision('resources', updated.id, updated)
}

export async function restoreResource(id: string): Promise<LibraryResource | null> {
  const resource = await getResourceById(id, { includeDeleted: true })
  if (!resource) return null
  if (!resource.deletedAt) return resource

  const updated: LibraryResource = {
    ...resource,
    deletedAt: null,
    updatedAt: new Date().toISOString(),
  }
  await saveResourceRecord(updated)
  await saveRevision('resources', updated.id, updated)
  return updated
}

/* -------------------------------------------------------------------------- */
/* Collection CRUD                                                            */
/* -------------------------------------------------------------------------- */

export type CollectionUploads = Pick<
  ResourceUploads,
  'cover' | 'coverImageUrl' | 'removeCover'
>

export async function createCollection(
  input: CollectionInput,
  uploads: CollectionUploads = {},
): Promise<LibraryCollection> {
  ensureContentStorage()

  const collections = await getAllCollections()
  const validated = validateCollectionInput(input)
  const slug = uniqueCollectionSlug(validated.slug, collections)
  const id = randomUUID()
  const now = new Date().toISOString()
  const coverImage = await resolveCoverUpload(uploads, validated.coverAlt)

  const collection: LibraryCollection = {
    id,
    slug,
    title: validated.title,
    description: validated.description,
    coverImage: coverImage ?? null,
    order: validated.order,
    createdAt: now,
    updatedAt: now,
  }

  await saveCollectionRecord(collection)
  await saveRevision('collections', collection.id, collection)
  return collection
}

export async function updateCollection(
  existing: LibraryCollection,
  input: CollectionInput,
  uploads: CollectionUploads = {},
): Promise<LibraryCollection> {
  ensureContentStorage()

  const collections = await getAllCollections()
  const validated = validateCollectionInput({
    title: input.title ?? existing.title,
    slug: input.slug ?? existing.slug,
    description: input.description ?? existing.description,
    order: input.order !== undefined ? input.order : existing.order,
    coverAlt: input.coverAlt ?? existing.coverImage?.alt ?? existing.title,
  })
  const slug = uniqueCollectionSlug(validated.slug, collections, existing.id)

  let coverImage = existing.coverImage
  if (uploads.removeCover) {
    coverImage = null
  } else if (uploads.cover || uploads.coverImageUrl) {
    coverImage = (await resolveCoverUpload(uploads, validated.coverAlt)) ?? null
  } else if (coverImage) {
    coverImage = { ...coverImage, alt: validated.coverAlt }
  }

  const updated: LibraryCollection = {
    ...existing,
    slug,
    title: validated.title,
    description: validated.description,
    coverImage,
    order: validated.order,
    updatedAt: new Date().toISOString(),
  }

  await saveCollectionRecord(updated)
  await saveRevision('collections', updated.id, updated)

  if (existing.coverImage && existing.coverImage.src !== updated.coverImage?.src) {
    await deleteCoverIfUnused(existing.coverImage.src, { collectionId: updated.id })
  }

  return updated
}

export async function deleteCollection(collection: LibraryCollection): Promise<void> {
  ensureContentStorage()
  await deleteJsonDocument(COLLECTION_PREFIX, LOCAL_COLLECTIONS_DIR, collection.id)
  await deleteCoverIfUnused(collection.coverImage?.src, {})

  const resources = await getAllResources({ includeDeleted: true })
  const affected = resources.filter((resource) =>
    resource.collectionIds.includes(collection.id),
  )
  for (const resource of affected) {
    const updated: LibraryResource = {
      ...resource,
      collectionIds: resource.collectionIds.filter((id) => id !== collection.id),
      updatedAt: new Date().toISOString(),
    }
    await saveResourceRecord(updated)
  }
}




export interface ValidatedCollection {
  title: string
  slug: string
  description: string
  order: number
  coverAlt: string
}

export function validateCollectionInput(input: CollectionInput): ValidatedCollection {
  const title = text(input.title).trim()
  if (title.length < 2 || title.length > 120) {
    throw new LibraryError('Please give the collection a title between 2 and 120 characters.')
  }
  const description = text(input.description).trim()
  if (description.length > 2000) {
    throw new LibraryError('Please keep the collection description under 2,000 characters.')
  }
  let order = 0
  if (input.order !== null && input.order !== undefined && input.order !== '') {
    const parsed = Number(input.order)
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 999) {
      throw new LibraryError('Sort order must be a number between 0 and 999.')
    }
    order = Math.floor(parsed)
  }
  return {
    title,
    slug: slugifyTeaStory(text(input.slug).trim() || title) || 'collection',
    description,
    order,
    coverAlt: text(input.coverAlt).trim().slice(0, 200) || title,
  }
}


