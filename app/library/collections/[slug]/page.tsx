import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react'
import Header from '../../../components/Header'
import Footer from '../../../components/Footer'
import {
  getCollectionBySlug,
  getPublishedResources,
  resourceKindLabel,
} from '@/lib/library'
import { formatGBP } from '@/lib/products'

export const dynamic = 'force-dynamic'

type CollectionPageProps = {
  params: { slug: string }
}

export async function generateMetadata({
  params,
}: CollectionPageProps): Promise<Metadata> {
  try {
    const collection = await getCollectionBySlug(params.slug)
    if (!collection) return { title: 'Leaf Library | Leaf Coaching' }
    return {
      title: `${collection.title} | Leaf Library | Leaf Coaching`,
      description: collection.description || `Resources in ${collection.title}.`,
    }
  } catch {
    return { title: 'Leaf Library | Leaf Coaching' }
  }
}

export default async function LibraryCollectionPage({ params }: CollectionPageProps) {
  const collection = await getCollectionBySlug(params.slug)
  if (!collection) notFound()

  const resources = (await getPublishedResources()).filter((resource) =>
    resource.collectionIds.includes(collection.id),
  )

  return (
    <main>
      <Header />
      <section className="relative overflow-hidden border-b hairline bg-sand section-padding">
        <div className="container-site">
          <Link
            href="/library"
            className="inline-flex items-center gap-2 text-sm text-ink-muted transition-colors hover:text-forest"
          >
            <ArrowLeft className="h-4 w-4" /> All library resources
          </Link>
          <p className="eyebrow mb-5 mt-8">Collection</p>
          <h1 className="text-balance font-serif text-5xl leading-[0.98] text-ink md:text-6xl">
            {collection.title}
          </h1>
          {collection.description && (
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">
              {collection.description}
            </p>
          )}
        </div>
      </section>

      <section className="section-padding">
        <div className="container-site">
          {resources.length === 0 ? (
            <div className="mx-auto max-w-xl rounded-[2rem] border border-ink/10 bg-white/60 px-8 py-16 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-forest/10 text-forest">
                <BookOpen className="h-5 w-5" />
              </span>
              <h2 className="mt-5 font-serif text-3xl text-ink">
                Nothing here just yet.
              </h2>
              <p className="mt-3 text-sm text-ink-soft">
                Resources added to this collection will appear here.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {resources.map((resource) => (
                <Link
                  key={resource.id}
                  href={`/library/${resource.slug}`}
                  className="group flex flex-col overflow-hidden rounded-[1.5rem] border border-ink/10 bg-white/55 transition-all duration-500 ease-soft hover:-translate-y-1 hover:border-forest/25 hover:shadow-[0_24px_60px_-40px_rgba(20,40,25,0.6)]"
                >
                  <div className="aspect-[3/2] bg-sand-deep">
                    {resource.coverImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={resource.coverImage.src}
                        alt={resource.coverImage.alt || resource.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-forest/50">
                        <BookOpen className="h-8 w-8" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-6">
                    <span className="rounded-full bg-forest/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-widest text-forest self-start">
                      {resourceKindLabel(resource.kind)}
                    </span>
                    <h3 className="mt-4 font-serif text-2xl leading-snug text-ink">
                      {resource.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-soft line-clamp-3">
                      {resource.summary}
                    </p>
                    <div className="mt-5 flex items-center justify-between gap-3">
                      <span className="font-serif text-xl text-forest">
                        {resource.access === 'paid' && resource.price !== null
                          ? formatGBP(resource.price)
                          : 'Free'}
                      </span>
                      <ArrowRight className="h-4 w-4 text-forest transition-transform group-hover:translate-x-1" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
      <Footer />
    </main>
  )
}
