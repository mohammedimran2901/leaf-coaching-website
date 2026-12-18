import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import Header from '../../../components/Header'
import Footer from '../../../components/Footer'
import LibraryResourceView from '../../../components/LibraryResourceView'
import { verifyPreviewToken } from '@/lib/signed-token'
import { getAllCollections, getResourceById } from '@/lib/library'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Resource preview | Leaf Coaching',
  robots: { index: false, follow: false },
}

export default async function ResourcePreviewPage({
  params,
  searchParams,
}: {
  params: { id: string }
  searchParams: { token?: string | string[] }
}) {
  const token = Array.isArray(searchParams.token)
    ? searchParams.token[0]
    : searchParams.token
  const verified = verifyPreviewToken(token, 'resource')
  if (!verified || verified.id !== params.id) {
    return (
      <main className="pt-32 md:pt-40">
        <Header />
        <section className="container-site pb-24 text-center">
          <p className="eyebrow">Preview</p>
          <h1 className="mt-3 font-serif text-4xl text-ink">This preview link has expired.</h1>
          <p className="mx-auto mt-4 max-w-lg text-ink-soft">
            Open the resource in the staff room and choose Preview again to generate
            a fresh link.
          </p>
          <Link href="/admin/library" className="btn-primary mt-8 inline-flex">
            <ArrowLeft className="h-4 w-4" /> Back to the staff room
          </Link>
        </section>
        <Footer />
      </main>
    )
  }

  const [resource, collections] = await Promise.all([
    getResourceById(params.id, { includeDeleted: true }),
    getAllCollections(),
  ])
  if (!resource) notFound()

  const collection = collections.find((entry) =>
    resource.collectionIds.includes(entry.id),
  )

  return (
    <main>
      <Header />
      <section className="pb-20 pt-32 md:pb-28 md:pt-40">
        <div className="container-site">
          <div className="mx-auto mb-8 max-w-3xl rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-center text-xs text-amber-950">
            Preview only — this resource is {resource.status} and is not indexed.
            {resource.status === 'published' && (
              <Link
                href={`/library/${resource.slug}`}
                className="ml-1 font-medium underline"
              >
                Open the live page
              </Link>
            )}
          </div>
          <LibraryResourceView
            resource={resource}
            preview
            collectionTitle={collection?.title}
          />
        </div>
      </section>
      <Footer />
    </main>
  )
}
