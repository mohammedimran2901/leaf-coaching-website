import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AlertTriangle, ArrowLeft } from 'lucide-react'
import LibraryResourceEditor from '../../../../components/LibraryResourceEditor'
import { getAdminSession } from '@/lib/admin-auth'
import {
  getAllCollections,
  getResourceById,
  libraryStorageMode,
  type LibraryResource,
} from '@/lib/library'
import { createPreviewToken, createUploadToken } from '@/lib/signed-token'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Edit library resource | Leaf Coaching',
  robots: { index: false, follow: false },
}

export default async function EditLibraryResourcePage({
  params,
}: {
  params: { id: string }
}) {
  const session = getAdminSession()
  const canPublish = session ? session.role !== 'editor' : false

  let resource: LibraryResource | null = null
  let loadError = ''
  try {
    resource = await getResourceById(params.id)
  } catch (error) {
    console.error('[library] editor load failed', error)
    loadError = 'This resource could not be loaded. Please try again in a moment.'
  }

  if (loadError) {
    return (
      <div>
        <Link
          href="/admin/library"
          className="inline-flex items-center gap-2 text-sm text-ink-soft transition hover:text-forest"
        >
          <ArrowLeft className="h-4 w-4" /> All resources
        </Link>
        <div className="mt-6 flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{loadError}</p>
        </div>
      </div>
    )
  }

  if (!resource) notFound()

  const collections = await getAllCollections().catch(() => [])
  const previewUrl = `/preview/resource/${resource.id}?token=${encodeURIComponent(
    createPreviewToken('resource', resource.id),
  )}`

  return (
    <div>
      <p className="eyebrow">Editing</p>
      <h1 className="mt-2 font-serif text-3xl leading-tight text-ink md:text-4xl">
        {resource.title}
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
        Make your changes, then save. Published resources update on the public site
        immediately.
      </p>
      <LibraryResourceEditor
        resource={resource}
        collections={collections.map(({ id, title }) => ({ id, title }))}
        storageMode={libraryStorageMode}
        uploadToken={createUploadToken()}
        canPublish={canPublish}
        previewUrl={previewUrl}
      />
    </div>
  )
}
