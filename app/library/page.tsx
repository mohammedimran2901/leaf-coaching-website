import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, BookOpen, FolderOpen, Layers } from 'lucide-react'
import Header from '../components/Header'
import Footer from '../components/Footer'
import {
  getAllCollections,
  getPublishedResources,
  resourceKindLabel,
  type LibraryCollection,
  type LibraryResource,
} from '@/lib/library'
import { formatGBP } from '@/lib/products'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'The Leaf Library | Leaf Coaching',
  description:
    'Free and paid booklets, workbooks and guides from Leaf Coaching — culturally sensitive resources for the work between coaching sessions.',
}

function ResourceCard({ resource }: { resource: LibraryResource }) {
  const paid = resource.access === 'paid' && resource.price !== null
  return (
    <Link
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
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-forest/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-widest text-forest">
            {resourceKindLabel(resource.kind)}
          </span>
          <span
            className={`rounded-full px-2.5 py-1 text-[10px] font-medium uppercase tracking-widest ${
              paid ? 'bg-clay text-sand' : 'bg-clay-pale text-clay'
            }`}
          >
            {paid ? formatGBP(resource.price as number) : 'Free'}
          </span>
        </div>
        <h3 className="mt-4 font-serif text-2xl leading-snug text-ink">
          {resource.title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft line-clamp-3">
          {resource.summary}
        </p>
        <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-forest">
          View resource <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  )
}

function CollectionCard({ collection }: { collection: LibraryCollection }) {
  return (
    <Link
      href={`/library/collections/${collection.slug}`}
      className="group flex items-center gap-4 rounded-2xl border border-forest/15 bg-white/55 p-5 transition hover:border-forest/35 hover:bg-white/80"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-forest/10 text-forest">
        <FolderOpen className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-serif text-xl text-ink">{collection.title}</span>
        {collection.description && (
          <span className="mt-1 block truncate text-xs text-ink-muted">
            {collection.description}
          </span>
        )}
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-forest" />
    </Link>
  )
}

export default async function LibraryPage() {
  let resources: LibraryResource[] = []
  let collections: LibraryCollection[] = []
  try {
    ;[resources, collections] = await Promise.all([
      getPublishedResources(),
      getAllCollections(),
    ])
  } catch (error) {
    console.error('[library] could not load the library', error)
  }

  return (
    <main>
      <Header />

      <section className="relative overflow-hidden border-b hairline bg-sand section-padding">
        <div className="container-site">
          <div className="grid gap-10 md:grid-cols-12 md:items-end">
            <div className="md:col-span-8">
              <p className="eyebrow mb-5">The Leaf Library</p>
              <h1 className="text-balance font-serif text-5xl leading-[0.98] text-ink md:text-7xl">
                Take what you
                <br />
                <em className="italic text-forest">need home.</em>
              </h1>
              <p className="mt-7 max-w-2xl text-lg leading-relaxed text-ink-soft">
                Booklets, workbooks and gentle guides for the days between sessions —
                free to download or yours to keep after purchase.
              </p>
            </div>
            <div className="md:col-span-4">
              <div className="rounded-[1.5rem] border border-forest/15 bg-white/50 p-6">
                <p className="flex items-center gap-2 text-xs uppercase tracking-widest text-clay">
                  <Layers className="h-4 w-4" /> Free &amp; paid resources
                </p>
                <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                  Everything is delivered as an instant PDF. Free resources are one
                  click away; paid ones use secure PayPal checkout.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {collections.length > 0 && (
        <section className="border-b hairline bg-white/35 py-12 md:py-16">
          <div className="container-site">
            <p className="eyebrow mb-5">Collections</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {collections.map((collection) => (
                <CollectionCard key={collection.id} collection={collection} />
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="section-padding">
        <div className="container-site">
          {resources.length === 0 ? (
            <div className="mx-auto max-w-xl rounded-[2rem] border border-ink/10 bg-white/60 px-8 py-16 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-forest/10 text-forest">
                <BookOpen className="h-5 w-5" />
              </span>
              <h2 className="mt-5 font-serif text-3xl text-ink">
                New resources are on their way.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                In the meantime, the books and workbooks in the shop are ready to read.
              </p>
              <Link href="/books" className="btn-primary mt-7 inline-flex">
                Explore books &amp; workbooks <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="eyebrow mb-3">All resources</p>
                  <h2 className="font-serif text-4xl leading-tight text-ink md:text-5xl">
                    Browse the library.
                  </h2>
                </div>
                <Link
                  href="/books"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-forest underline-offset-4 hover:underline"
                >
                  Books &amp; workbooks <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {resources.map((resource) => (
                  <ResourceCard key={resource.id} resource={resource} />
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      <Footer />
    </main>
  )
}
