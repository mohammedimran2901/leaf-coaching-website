import type { Metadata } from 'next'
import CollectionEditor from '../../../components/CollectionEditor'
import { libraryStorageMode } from '@/lib/library'
import { createUploadToken } from '@/lib/signed-token'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'New collection | Leaf Coaching',
  robots: { index: false, follow: false },
}

export default function NewCollectionPage() {
  return (
    <div>
      <p className="eyebrow">New collection</p>
      <h1 className="mt-2 font-serif text-3xl leading-tight text-ink md:text-4xl">
        Create a collection.
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
        Give it a name and a short introduction. You can add resources to it later
        from the resource editor.
      </p>
      <CollectionEditor
        storageMode={libraryStorageMode}
        uploadToken={createUploadToken()}
      />
    </div>
  )
}
