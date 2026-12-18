import Link from 'next/link'
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FileText,
  Leaf,
  Lock,
  ShieldCheck,
} from 'lucide-react'
import TeaStoryBody from './TeaStoryBody'
import { formatGBP } from '@/lib/products'
import { resourceKindLabel, type LibraryResource } from '@/lib/library'

export default function LibraryResourceView({
  resource,
  preview = false,
  collectionTitle,
}: {
  resource: LibraryResource
  preview?: boolean
  collectionTitle?: string
}) {
  const isPaid = resource.access === 'paid' && resource.price !== null
  const hasPreview = Boolean(resource.previewFile) && !preview
  const label = resourceKindLabel(resource.kind)

  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
      <div className="lg:col-span-5">
        {resource.coverImage ? (
          <div className="overflow-hidden rounded-[1.5rem] border border-ink/10 bg-sand-deep shadow-[0_28px_55px_-32px_rgba(20,40,25,0.5)]">
            <div className="aspect-[3/4]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resource.coverImage.src}
                alt={resource.coverImage.alt || resource.title}
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        ) : (
          <div className="flex aspect-[3/4] flex-col items-center justify-center gap-3 rounded-[1.5rem] border border-dashed border-forest/25 bg-gradient-to-br from-sand to-[#E2E9DD] p-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-forest/10 text-forest">
              <FileText className="h-6 w-6" />
            </span>
            <p className="font-serif text-2xl text-ink">{resource.title}</p>
            <p className="text-xs uppercase tracking-widest text-ink-muted">{label}</p>
          </div>
        )}

        <div className="mt-6 rounded-[1.5rem] border hairline bg-white/60 p-6">
          <p className="text-[11px] uppercase tracking-widest text-ink-muted">
            {resource.meta ||
              `${label} · ${resource.access === 'paid' ? 'instant download' : 'free download'}`}
          </p>
          {isPaid ? (
            <p className="mt-2 flex flex-wrap items-baseline gap-2">
              <span className="font-serif text-4xl text-forest">
                {formatGBP(resource.price as number)}
              </span>
              {resource.compareAtPrice && (
                <span className="font-sans text-base text-ink-muted line-through">
                  {formatGBP(resource.compareAtPrice)}
                </span>
              )}
              {resource.saleLabel && (
                <span className="rounded-full bg-clay px-2.5 py-1 text-[9px] uppercase tracking-widest text-sand">
                  {resource.saleLabel}
                </span>
              )}
            </p>
          ) : (
            <p className="mt-2 font-serif text-3xl text-forest">Free</p>
          )}

          <div className="mt-5 flex flex-col gap-3">
            {preview ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
                This is a preview of a draft. Download and buy buttons start working
                once the resource is published.
              </p>
            ) : isPaid ? (
              <Link
                href={`/pay?product=${resource.id}`}
                className="btn-primary w-full justify-center"
              >
                <Lock className="h-4 w-4" /> Buy for {formatGBP(resource.price as number)}
              </Link>
            ) : resource.file ? (
              <a
                href={`/api/library/download/${resource.slug}`}
                className="btn-primary w-full justify-center"
                download
              >
                <Download className="h-4 w-4" /> Download free
              </a>
            ) : resource.externalUrl ? (
              <a
                href={resource.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary w-full justify-center"
              >
                <ExternalLink className="h-4 w-4" /> Open resource
              </a>
            ) : (
              <p className="text-sm text-ink-muted">This resource is coming soon.</p>
            )}

            {hasPreview && (
              <a
                href={`/api/library/preview/${resource.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-forest/25 px-5 py-3.5 text-sm font-medium tracking-wide text-forest transition-colors duration-500 hover:border-forest hover:bg-forest/5"
              >
                <FileText className="h-4 w-4" />
                {resource.previewLabel || 'Read a free preview'}
                {resource.previewPages ? (
                  <span className="text-ink-muted"> · {resource.previewPages} pages</span>
                ) : null}
              </a>
            )}
          </div>

          <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-ink-muted">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />
            {isPaid
              ? 'Secure PayPal checkout. Your download link appears straight after payment and stays valid for seven days.'
              : 'Free to download. No account needed.'}
          </p>
        </div>
      </div>

      <div className="lg:col-span-7">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-muted">
          <Link
            href="/library"
            className="inline-flex items-center gap-2 transition-colors hover:text-forest"
          >
            <ArrowLeft className="h-4 w-4" /> All library resources
          </Link>
          {collectionTitle && (
            <>
              <span aria-hidden="true" className="text-ink/25">/</span>
              <span>{collectionTitle}</span>
            </>
          )}
        </div>

        <p className="eyebrow mt-6">
          {label} · {resource.access === 'paid' ? 'Paid' : 'Free'}
          {resource.featured ? ' · Featured' : ''}
        </p>
        <h1 className="mt-3 text-balance font-serif text-4xl leading-[1.05] text-ink md:text-5xl">
          {resource.title}
        </h1>
        {resource.subtitle && (
          <p className="mt-3 font-serif text-xl text-ink-soft">{resource.subtitle}</p>
        )}
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">
          {resource.summary}
        </p>

        <div className="mt-8 border-t hairline pt-8">
          <TeaStoryBody body={resource.description} />
        </div>

        {resource.tags.length > 0 && (
          <div className="mt-10 flex flex-wrap gap-2">
            {resource.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-forest/15 bg-white/50 px-3 py-1 text-xs text-ink-soft"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="mt-12 flex items-center gap-4 border-t border-ink/10 pt-8 text-forest">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-forest/10">
            <Leaf className="h-4 w-4" />
          </span>
          <p className="text-sm text-ink-soft">
            A Leaf Coaching resource, written by Aamna Khokhar.
          </p>
        </div>
      </div>
    </div>
  )
}
