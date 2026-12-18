import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import CollectionEditor from '../../../../components/CollectionEditor'
import { getCollectionById, libraryStorageMode } from '@/lib/library'
import { createUploadToken } from '@/lib/signed-token'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Edit collection | Leaf Coaching',
  robots: { index: false, follow: false },
}

export default async function EditCollectionPage({
  params,
}: {
  params: { id: string }
}) {
  const collection = await getCollectionById(params.id)
  if (!collection) notFound()

  return (
    <div>
      <p className="eyebrow">Editing collection</p>
      <h1 className="mt-2 font-serif text-3xl leading-tight text-ink md:text-4xl">
        {collection.title}
      </h1>
      <CollectionEditor
        collection={collection}
        storageMode={libraryStorageMode}
        uploadToken={createUploadToken()}
      />
    </div>
  )
}
