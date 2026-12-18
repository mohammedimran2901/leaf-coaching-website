import type { Metadata } from 'next'
import Link from 'next/link'
import {
  AlertTriangle,
  Cloud,
  Eye,
  HardDrive,
  LibraryBig,
  Pencil,
  Plus,
} from 'lucide-react'
import DeleteResourceButton from '../../components/DeleteResourceButton'
import RestoreResourceButton from '../../components/RestoreResourceButton'
import { getAdminSession } from '@/lib/admin-auth'
import { formatGBP } from '@/lib/products'
import {
  getAllCollections,
  getAllResources,
  libraryStorageMode,
  resourceKindLabel,
  type LibraryResource,
} from '@/lib/library'
import { createPreviewToken } from '@/lib/signed-token'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Library admin | Leaf Coaching',
  robots: { index: false, follow: false },
}

function updatedLabel(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function previewHref(resource: LibraryResource): string {
  return `/preview/resource/${resource.id}?token=${encodeURIComponent(
    createPreviewToken('resource', resource.id),
  )}`
}

export default async function AdminLibraryPage() {
  const session = getAdminSession()
  const canPublish = session ? session.role !== 'editor' : false

  let resources: LibraryResource[] = []
  let collectionCount = 0
  let loadError = ''
  try {
    const [allResources, collections] = await Promise.all([
      getAllResources({ includeDeleted: true }),
      getAllCollections(),
    ])
    resources = allResources
    collectionCount = collections.length
  } catch (error) {
    console.error('[library] admin list failed', error)
    loadError = 'Resources could not be loaded. Check the storage connection.'
  }

  const active = resources.filter((resource) => !resource.deletedAt)
  const deleted = resources.filter((resource) => resource.deletedAt)
  const published = active.filter((resource) => resource.status === 'published').length
  const drafts = active.length - published

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Library</p>
          <h1 className="mt-3 font-serif text-4xl leading-tight text-ink md:text-5xl">
            The leaf library desk.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft">
            Add booklets, workbooks and free downloads. Upload the PDF, set a price
            if it is paid, preview, then publish. Paid resources appear in checkout
            automatically.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link href="/admin/collections" className="btn-ghost">
            Collections
          </Link>
          <Link href="/admin/library/new" className="btn-primary">
            <Plus className="h-4 w-4" /> New resource
          </Link>
        </div>
      </div>

      {libraryStorageMode === 'unavailable' && (
        <div className="mt-7 flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Storage is not connected.</p>
            <p className="mt-1 leading-relaxed text-red-800/80">
              Connect a Vercel Blob store to this project and redeploy before
              uploading resources.
            </p>
          </div>
        </div>
      )}

      {libraryStorageMode === 'local' && (
        <div className="mt-7 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <HardDrive className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Local development storage is active.</p>
            <p className="mt-1 leading-relaxed text-amber-900/80">
              Files are saved to <code>.data/library</code> and images to{' '}
              <code>public/uploads/library</code>. Connect Vercel Blob before going
              live.
            </p>
          </div>
        </div>
      )}

      {libraryStorageMode === 'blob' && (
        <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-forest/5 px-3 py-1.5 text-[11px] text-forest">
          <Cloud className="h-3.5 w-3.5" /> Connected to Vercel Blob
        </p>
      )}

      {loadError && (
        <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {loadError}
        </p>
      )}

      <div className="mt-8 grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="rounded-2xl border border-ink/10 bg-white/60 p-4">
          <p className="font-serif text-3xl text-forest">{published}</p>
          <p className="mt-1 text-[11px] uppercase tracking-wider text-ink-muted">Published</p>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-white/60 p-4">
          <p className="font-serif text-3xl text-clay">{drafts}</p>
          <p className="mt-1 text-[11px] uppercase tracking-wider text-ink-muted">Drafts</p>
        </div>
      </div>

      <p className="mt-4 text-xs text-ink-muted">
        {collectionCount} collection{collectionCount === 1 ? '' : 's'} ·{' '}
        {deleted.length} deleted
      </p>

      <div className="mt-8 overflow-hidden rounded-[1.5rem] border border-ink/10 bg-white/55">
        {active.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-forest/10 text-forest">
              <LibraryBig className="h-5 w-5" />
            </span>
            <h2 className="mt-5 font-serif text-2xl text-ink">No resources yet.</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-soft">
              Start with a booklet or a free download. You can save it as a draft
              and add files later.
            </p>
            <Link href="/admin/library/new" className="btn-primary mt-6">
              <Plus className="h-4 w-4" /> Add the first resource
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-ink/10">
            {active.map((resource) => (
              <li key={resource.id}>
                <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                  <div className="h-20 w-full shrink-0 overflow-hidden rounded-xl bg-sand-deep sm:w-20">
                    {resource.coverImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={resource.coverImage.src}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full items-center justify-center text-forest/40">
                        <LibraryBig className="h-5 w-5" />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider ${
                          resource.status === 'published'
                            ? 'bg-forest/10 text-forest'
                            : 'bg-clay/10 text-clay'
                        }`}
                      >
                        {resource.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                      <span className="rounded-full bg-ink/5 px-2.5 py-1 text-[10px] uppercase tracking-wider text-ink-soft">
                        {resourceKindLabel(resource.kind)}
                      </span>
                      <span className="text-[11px] text-ink-muted">
                        {resource.access === 'paid' && resource.price !== null
                          ? formatGBP(resource.price)
                          : 'Free'}
                      </span>
                    </div>
                    <h2 className="mt-2 truncate font-serif text-xl text-ink">
                      {resource.title}
                    </h2>
                    <p className="mt-1 truncate text-xs text-ink-muted">
                      /library/{resource.slug}
                      {resource.updatedAt && ` · updated ${updatedLabel(resource.updatedAt)}`}
                      {resource.file ? '' : ' · no PDF yet'}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1 self-end sm:self-auto">
                    <Link
                      href={previewHref(resource)}
                      target="_blank"
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-ink-soft transition hover:bg-forest/5 hover:text-forest"
                    >
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </Link>
                    {resource.status === 'published' && (
                      <Link
                        href={`/library/${resource.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-ink-soft transition hover:bg-forest/5 hover:text-forest"
                      >
                        View
                      </Link>
                    )}
                    <Link
                      href={`/admin/library/${resource.id}/edit`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-forest/5 px-3 py-2 text-xs font-medium text-forest transition hover:bg-forest/10"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Link>
                    {canPublish && (
                      <DeleteResourceButton resourceId={resource.id} resourceTitle={resource.title} />
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {deleted.length > 0 && (
        <div className="mt-8">
          <h2 className="font-serif text-2xl text-ink">Recently deleted</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Deleted resources are hidden from the site. Restore one to bring it back.
          </p>
          <ul className="mt-4 space-y-2">
            {deleted.map((resource) => (
              <li
                key={resource.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-white/45 px-4 py-3"
              >
                <span className="min-w-0">
                  <span className="block truncate font-serif text-lg text-ink-soft">
                    {resource.title}
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    deleted {updatedLabel(resource.deletedAt ?? resource.updatedAt)}
                  </span>
                </span>
                {canPublish && <RestoreResourceButton resourceId={resource.id} />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
