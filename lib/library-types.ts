/**
 * Shared Library types and constants. Safe to import in client components.
 */

export type ResourceKind =
  | 'booklet'
  | 'workbook'
  | 'ebook'
  | 'pdf'
  | 'audio'
  | 'video'
  | 'template'
  | 'other'

export const RESOURCE_KINDS: Array<{ id: ResourceKind; label: string }> = [
  { id: 'booklet', label: 'Booklet' },
  { id: 'workbook', label: 'Workbook' },
  { id: 'ebook', label: 'E-book' },
  { id: 'pdf', label: 'PDF guide' },
  { id: 'audio', label: 'Audio' },
  { id: 'video', label: 'Video' },
  { id: 'template', label: 'Template' },
  { id: 'other', label: 'Other resource' },
]

export function resourceKindLabel(kind: ResourceKind): string {
  return RESOURCE_KINDS.find((entry) => entry.id === kind)?.label ?? 'Resource'
}

export type ResourceAccess = 'free' | 'paid'
export type ResourceStatus = 'draft' | 'published'

export interface ResourceImage {
  src: string
  alt: string
}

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
  access: 'public' | 'private'
}

export interface LibraryResource {
  id: string
  slug: string
  title: string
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
  coverImage: ResourceImage | null
  collectionIds: string[]
  tags: string[]
  file: StoredFile | null
  previewFile: StoredFile | null
  previewLabel: string
  previewPages: number | null
  externalUrl: string
  featured: boolean
  status: ResourceStatus
  publishedAt: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface LibraryCollection {
  id: string
  slug: string
  title: string
  description: string
  coverImage: ResourceImage | null
  order: number
  createdAt: string
  updatedAt: string
}

export interface ResourceInput {
  title?: string
  slug?: string
  subtitle?: string
  summary?: string
  description?: string
  kind?: string
  access?: string
  price?: string | number | null
  compareAtPrice?: string | number | null
  saleLabel?: string
  badge?: string
  meta?: string
  collectionIds?: unknown
  tags?: unknown
  externalUrl?: string
  featured?: boolean
  status?: string
  publishedAt?: string
  coverAlt?: string
  previewLabel?: string
  previewPages?: string | number | null
}

export interface CollectionInput {
  title?: string
  slug?: string
  description?: string
  order?: string | number | null
  coverAlt?: string
}

export interface ResourceUploads {
  cover?: unknown
  file?: unknown
  preview?: unknown
  coverImageUrl?: string | null
  /** Public https link to a PDF that the server downloads (content API). */
  fileUrl?: string | null
  /** Public https link to a sample/preview PDF that the server downloads. */
  previewFileUrl?: string | null
  /** Plain text the server typesets into the PDF (content API, Markdown subset). */
  pdfContent?: string | null
  removeCover?: boolean
  removeFile?: boolean
  removePreview?: boolean
}
