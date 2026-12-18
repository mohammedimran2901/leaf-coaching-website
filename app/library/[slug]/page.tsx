import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Header from '../../components/Header'
import Footer from '../../components/Footer'
import LibraryResourceView from '../../components/LibraryResourceView'
import {
  getAllCollections,
  getResourceBySlug,
  type LibraryResource,
} from '@/lib/library'

export const dynamic = 'force-dynamic'

type LibraryResourcePageProps = {
  params: { slug: string }
}

export async function generateMetadata({
  params,
}: LibraryResourcePageProps): Promise<Metadata> {
  try {
    const resource = await getResourceBySlug(params.slug)
    if (!resource) return { title: 'Leaf Library | Leaf Coaching' }
    return {
      title: `${resource.title} | Leaf Coaching`,
      description: resource.summary,
      openGraph: {
        title: resource.title,
        description: resource.summary,
        images: resource.coverImage ? [{ url: resource.coverImage.src }] : undefined,
      },
    }
  } catch {
    return { title: 'Leaf Library | Leaf Coaching' }
  }
}

export default async function LibraryResourcePage({
  params,
}: LibraryResourcePageProps) {
  let resource: LibraryResource | null = null
  try {
    resource = await getResourceBySlug(params.slug)
  } catch (error) {
    console.error('[library] could not load resource', error)
  }
  if (!resource) notFound()

  let collectionTitle: string | undefined
  try {
    const collections = await getAllCollections()
    collectionTitle = collections.find((collection) =>
      resource?.collectionIds.includes(collection.id),
    )?.title
  } catch {
    collectionTitle = undefined
  }

  return (
    <main>
      <Header />
      <section className="pb-20 pt-32 md:pb-28 md:pt-40">
        <div className="container-site">
          <LibraryResourceView resource={resource} collectionTitle={collectionTitle} />
        </div>
      </section>
      <Footer />
    </main>
  )
}
