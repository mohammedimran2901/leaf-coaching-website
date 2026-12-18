import 'server-only'

import { PRODUCTS, type Product } from './products'
import {
  getPublishedResourceById,
  getPublishedResources,
  resourceKindLabel,
  type LibraryResource,
} from './library'

/**
 * The live catalogue is the static services/books in `lib/products.ts` plus
 * every published, paid library resource managed from `/admin/library`.
 * Checkout and download routes always resolve prices from here on the server.
 */

export function resourceToProduct(resource: LibraryResource): Product | null {
  if (resource.access !== 'paid' || resource.price === null) return null
  if (!resource.file) return null

  const kind = resourceKindLabel(resource.kind)

  return {
    id: resource.id,
    name: resource.title,
    price: resource.price,
    compareAtPrice: resource.compareAtPrice ?? undefined,
    saleLabel: resource.saleLabel || undefined,
    category: 'books',
    summary: resource.summary,
    description: resource.description,
    meta: resource.meta || `${kind} · instant download`,
    badge: resource.badge || undefined,
    digital: true,
    download: {
      file: resource.file.pathname,
      filename: resource.file.filename,
      storage: resource.file.storage === 'blob' ? 'blob' : 'repo',
      access: resource.file.access,
    },
    preview: resource.previewFile
      ? {
          file: `/api/library/preview/${resource.slug}`,
          label: resource.previewLabel || 'Read a free preview',
          pages: resource.previewPages ?? 0,
        }
      : undefined,
    image: resource.coverImage
      ? {
          src: resource.coverImage.src,
          alt: resource.coverImage.alt || resource.title,
          width: 1200,
          height: 1600,
        }
      : undefined,
  }
}

export async function getCatalog(): Promise<Product[]> {
  let dynamic: Product[] = []
  try {
    const resources = await getPublishedResources()
    dynamic = resources
      .map(resourceToProduct)
      .filter((product): product is Product => product !== null)
  } catch (error) {
    // A storage outage should not take the existing checkout offline.
    console.error('[catalog] could not load library resources', error)
  }
  return [...PRODUCTS, ...dynamic]
}

export async function getCatalogProduct(id: string): Promise<Product | undefined> {
  const staticProduct = PRODUCTS.find((product) => product.id === id)
  if (staticProduct) return staticProduct

  try {
    const resource = await getPublishedResourceById(id)
    return resource ? resourceToProduct(resource) ?? undefined : undefined
  } catch (error) {
    console.error('[catalog] could not load library resource', { id, error })
    return undefined
  }
}
