import type { Metadata } from 'next'
import LibraryResourceEditor from '../../../components/LibraryResourceEditor'
import { getAdminSession } from '@/lib/admin-auth'
import { getAllCollections, libraryStorageMode } from '@/lib/library'
import { createUploadToken } from '@/lib/signed-token'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'New library resource | Leaf Coaching',
  robots: { index: false, follow: false },
}

export default async function NewLibraryResourcePage() {
  const session = getAdminSession()
  const canPublish = session ? session.role !== 'editor' : false
  const collections = await getAllCollections().catch(() => [])

  return (
    <div>
      <p className="eyebrow">New resource</p>
      <h1 className="mt-2 font-serif text-3xl leading-tight text-ink md:text-4xl">
        Add to the library.
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
        Create a booklet, workbook or free download. Save it as a draft, upload the
        PDF and publish when it is ready.
      </p>
      <LibraryResourceEditor
        collections={collections.map(({ id, title }) => ({ id, title }))}
        storageMode={libraryStorageMode}
        uploadToken={createUploadToken()}
        canPublish={canPublish}
      />
    </div>
  )
}
