import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import Header from '../../../components/Header'
import Footer from '../../../components/Footer'
import TeaStoryBody from '../../../components/TeaStoryBody'
import { verifyPreviewToken } from '@/lib/signed-token'
import { getTeaStoryById } from '@/lib/tea-stories'
import { formatTeaStoryDate, teaStoryReadingTime } from '@/lib/tea-story-utils'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Story preview | Leaf Coaching',
  robots: { index: false, follow: false },
}

export default async function StoryPreviewPage({
  params,
  searchParams,
}: {
  params: { id: string }
  searchParams: { token?: string | string[] }
}) {
  const token = Array.isArray(searchParams.token)
    ? searchParams.token[0]
    : searchParams.token
  const verified = verifyPreviewToken(token, 'story')
  if (!verified || verified.id !== params.id) {
    return (
      <main className="pt-32 md:pt-40">
        <Header />
        <section className="container-site pb-24 text-center">
          <p className="eyebrow">Preview</p>
          <h1 className="mt-3 font-serif text-4xl text-ink">This preview link has expired.</h1>
          <p className="mx-auto mt-4 max-w-lg text-ink-soft">
            Open the story in the staff room and choose Preview again to generate a
            fresh link.
          </p>
          <Link href="/admin/tea-stories" className="btn-primary mt-8 inline-flex">
            <ArrowLeft className="h-4 w-4" /> Back to the staff room
          </Link>
        </section>
        <Footer />
      </main>
    )
  }

  const story = await getTeaStoryById(params.id)
  if (!story) notFound()

  return (
    <main>
      <Header />
      <article className="pb-20 pt-32 md:pb-28 md:pt-40">
        <div className="container-site">
          <div className="mx-auto max-w-3xl rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-center text-xs text-amber-950">
            Preview only — this story is {story.published ? 'published' : 'a draft'} and is
            not indexed.
          </div>

          <header className="mx-auto mt-10 max-w-3xl text-center md:mt-14">
            <p className="text-xs uppercase tracking-widest text-ink-muted">
              Tea Stories · {formatTeaStoryDate(story.publishedAt)} ·{' '}
              {teaStoryReadingTime(story.body)} min read
            </p>
            <h1 className="mt-6 text-balance font-serif text-4xl leading-[1.05] text-ink sm:text-5xl md:text-6xl">
              {story.title}
            </h1>
            {story.excerpt && (
              <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft md:text-xl">
                {story.excerpt}
              </p>
            )}
          </header>

          {story.imageUrl && (
            <div className="mx-auto mt-10 max-w-5xl overflow-hidden rounded-[1.75rem] bg-sand-deep md:mt-14 md:rounded-[2rem]">
              <div className="aspect-[4/3] sm:aspect-[16/9]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={story.imageUrl} alt="" className="h-full w-full object-cover" />
              </div>
            </div>
          )}

          <div className="mx-auto mt-12 max-w-2xl md:mt-16">
            <TeaStoryBody body={story.body} />
          </div>
        </div>
      </article>
      <Footer />
    </main>
  )
}
