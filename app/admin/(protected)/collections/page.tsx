import type { Metadata } from 'next'
import Link from 'next/link'
import { Eye, FolderOpen, Pencil, Plus } from 'lucide-react'
import DeleteCollectionButton from '../../components/DeleteCollectionButton'
import { getAdminSession } from '@/lib/admin-auth'
import { getAllCollections, getAllResources } from '@/lib/library'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Collections admin | Leaf Coaching',
  robots: { index: false, follow: false },
}

export default async function AdminCollectionsPage() {
  const session = getAdminSession()
  const canDelete = session ? session.role !== 'editor' : false

  const [collections, resources] = await Promise.all([
    getAllCollections().catch(() => []),
    getAllResources().catch(() => []),
  ])

  function countFor(collectionId: string): number {
    return resources.filter(
      (resource) =>
        resource.status === 'published' && resource.collectionIds.includes(collectionId),
    ).length
  }

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Collections</p>
          <h1 className="mt-3 font-serif text-4xl leading-tight text-ink md:text-5xl">
            Group the library.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft">
            Collections are pages that gather resources together — for example “For
            the hard days” or “Workbooks”. Add resources to a collection from the
            resource editor.
          </p>
        </div>
        <Link href="/admin/collections/new" className="btn-primary shrink-0">
          <Plus className="h-4 w-4" /> New collection
        </Link>
      </div>

      <div className="mt-8 overflow-hidden rounded-[1.5rem] border border-ink/10 bg-white/55">
        {collections.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-forest/10 text-forest">
              <FolderOpen className="h-5 w-5" />
            </span>
            <h2 className="mt-5 font-serif text-2xl text-ink">No collections yet.</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-soft">
              Create a collection to group related booklets and guides on their own
              page.
            </p>
            <Link href="/admin/collections/new" className="btn-primary mt-6">
              <Plus className="h-4 w-4" /> Create the first collection
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-ink/10">
            {collections.map((collection) => (
              <li
                key={collection.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest/10 text-forest">
                  <FolderOpen className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-serif text-xl text-ink">
                    {collection.title}
                  </h2>
                  <p className="truncate text-xs text-ink-muted">
                    /library/collections/{collection.slug} · {countFor(collection.id)}{' '}
                    published resource{countFor(collection.id) === 1 ? '' : 's'} ·
                    order {collection.order}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1 self-end sm:self-auto">
                  <Link
                    href={`/library/collections/${collection.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-ink-soft transition hover:bg-forest/5 hover:text-forest"
                  >
                    <Eye className="h-3.5 w-3.5" /> View
                  </Link>
                  <Link
                    href={`/admin/collections/${collection.id}/edit`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-forest/5 px-3 py-2 text-xs font-medium text-forest transition hover:bg-forest/10"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Link>
                  {canDelete && (
                    <DeleteCollectionButton
                      collectionId={collection.id}
                      collectionTitle={collection.title}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
