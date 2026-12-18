'use client'

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ExternalLink,
  FileText,
  ImagePlus,
  Loader2,
  Save,
  Trash2,
} from 'lucide-react'
import { RESOURCE_KINDS, type LibraryResource } from '@/lib/library-types'
import { slugifyTeaStory, todayAsDateInput } from '@/lib/tea-story-utils'
import { uploadAdminFile } from './uploadFile'

const MAX_IMAGE_BYTES = 20 * 1024 * 1024

export default function LibraryResourceEditor({
  resource,
  collections,
  storageMode,
  uploadToken,
  canPublish,
  previewUrl,
}: {
  resource?: LibraryResource
  collections: Array<{ id: string; title: string }>
  storageMode: 'blob' | 'local' | 'unavailable'
  uploadToken: string
  canPublish: boolean
  previewUrl?: string
}) {
  const router = useRouter()
  const isEditing = Boolean(resource)
  const coverInputRef = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState(resource?.title ?? '')
  const [slug, setSlug] = useState(resource?.slug ?? '')
  const [slugEdited, setSlugEdited] = useState(Boolean(resource))
  const [subtitle, setSubtitle] = useState(resource?.subtitle ?? '')
  const [summary, setSummary] = useState(resource?.summary ?? '')
  const [description, setDescription] = useState(resource?.description ?? '')
  const [kind, setKind] = useState(resource?.kind ?? 'booklet')
  const [access, setAccess] = useState<'free' | 'paid'>(resource?.access ?? 'free')
  const [price, setPrice] = useState(resource?.price != null ? String(resource.price) : '')
  const [compareAtPrice, setCompareAtPrice] = useState(
    resource?.compareAtPrice != null ? String(resource.compareAtPrice) : '',
  )
  const [saleLabel, setSaleLabel] = useState(resource?.saleLabel ?? '')
  const [badge, setBadge] = useState(resource?.badge ?? '')
  const [meta, setMeta] = useState(resource?.meta ?? '')
  const [tags, setTags] = useState((resource?.tags ?? []).join(', '))
  const [collectionIds, setCollectionIds] = useState<string[]>(
    resource?.collectionIds ?? [],
  )
  const [externalUrl, setExternalUrl] = useState(resource?.externalUrl ?? '')
  const [featured, setFeatured] = useState(resource?.featured ?? false)
  const [status, setStatus] = useState<'draft' | 'published'>(
    canPublish ? (resource?.status ?? 'draft') : 'draft',
  )
  const [publishedAt, setPublishedAt] = useState(
    resource?.publishedAt ?? todayAsDateInput(),
  )
  const [previewLabel, setPreviewLabel] = useState(
    resource?.previewLabel ?? 'Read a free preview',
  )
  const [previewPages, setPreviewPages] = useState(
    resource?.previewPages != null ? String(resource.previewPages) : '',
  )

  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [coverPreview, setCoverPreview] = useState(resource?.coverImage?.src ?? '')
  const [coverRemoved, setCoverRemoved] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [fileRemoved, setFileRemoved] = useState(false)
  const [previewFile, setPreviewFile] = useState<File | null>(null)
  const [previewRemoved, setPreviewRemoved] = useState(false)

  const [error, setError] = useState('')
  const [statusText, setStatusText] = useState('')
  const [pending, setPending] = useState(false)

  function chooseCover(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0]
    if (!next) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(next.type)) {
      setError('Please choose a JPG, PNG, WebP or AVIF image.')
      event.target.value = ''
      return
    }
    if (next.size > MAX_IMAGE_BYTES) {
      setError('That image is over 20 MB. Please choose a smaller file.')
      event.target.value = ''
      return
    }
    setCoverFile(next)
    setCoverRemoved(false)
    setCoverPreview(URL.createObjectURL(next))
    setError('')
  }

  function removeCover() {
    setCoverFile(null)
    setCoverPreview('')
    setCoverRemoved(true)
    if (coverInputRef.current) coverInputRef.current.value = ''
  }

  function chooseDocument(
    event: ChangeEvent<HTMLInputElement>,
    setter: (value: File | null) => void,
    clearRemoved: () => void,
  ) {
    const next = event.target.files?.[0]
    if (!next) return
    if (next.type !== 'application/pdf') {
      setError('Please choose a PDF file.')
      event.target.value = ''
      return
    }
    setter(next)
    clearRemoved()
    setError('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError('')
    setStatusText('')

    try {
      if (title.trim().length < 2) throw new Error('Please add a title.')
      if (description.trim().length < 10) {
        throw new Error('Please write a description of at least 10 characters.')
      }
      if (access === 'paid' && !price.trim()) {
        throw new Error('Add a price for the paid resource.')
      }
      if (status === 'published' && !canPublish) {
        throw new Error('Only a publisher can publish. Save it as a draft instead.')
      }

      const body: Record<string, unknown> = {
        title,
        slug: slugEdited ? slug : slugifyTeaStory(title),
        subtitle,
        summary,
        description,
        kind,
        access,
        price: access === 'paid' ? price : null,
        compareAtPrice: access === 'paid' ? compareAtPrice || null : null,
        saleLabel,
        badge,
        meta,
        tags,
        collectionIds,
        externalUrl,
        featured,
        status,
        publishedAt,
        previewLabel,
        previewPages: previewPages || null,
        removeCover: coverRemoved,
        removeFile: fileRemoved,
        removePreview: previewRemoved,
      }

      if (coverFile) {
        setStatusText('Uploading cover image…')
        body.coverUpload = await uploadAdminFile(coverFile, 'image', {
          storageMode,
          uploadToken,
        })
      }
      if (file) {
        setStatusText('Uploading file…')
        body.fileUpload = await uploadAdminFile(file, 'document', {
          storageMode,
          uploadToken,
        })
      }
      if (previewFile) {
        setStatusText('Uploading preview…')
        body.previewUpload = await uploadAdminFile(previewFile, 'document', {
          storageMode,
          uploadToken,
        })
      }

      setStatusText('Saving…')
      const endpoint = isEditing
        ? `/api/admin/library/${resource?.id}`
        : '/api/admin/library'
      const response = await fetch(endpoint, {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = (await response.json().catch(() => ({}))) as {
        error?: string
        resource?: LibraryResource
      }
      if (response.status === 401) {
        router.replace('/admin/login')
        return
      }
      if (!response.ok || !data.resource) {
        throw new Error(data.error || 'The resource could not be saved.')
      }
      router.push('/admin/library')
      router.refresh()
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'The resource could not be saved. Please try again.',
      )
      setPending(false)
      setStatusText('')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8" noValidate>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/library"
          className="inline-flex items-center gap-2 text-sm text-ink-soft transition hover:text-forest"
        >
          <ArrowLeft className="h-4 w-4" /> All resources
        </Link>
        <div className="flex items-center gap-3">
          <span aria-live="polite" className="hidden text-xs text-ink-muted sm:block">
            {statusText}
          </span>
          <button
            type="submit"
            disabled={pending}
            className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {pending ? 'Saving…' : isEditing ? 'Save changes' : 'Create resource'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <section className="rounded-[1.5rem] border border-ink/10 bg-white/70 p-5 sm:p-6">
            <h2 className="font-serif text-xl text-ink">The resource</h2>

            <div className="mt-5">
              <label htmlFor="resource-title" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                Title
              </label>
              <input
                id="resource-title"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value)
                  if (!slugEdited) setSlug(slugifyTeaStory(event.target.value))
                }}
                maxLength={140}
                placeholder="A gentle guide to…"
                className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 font-serif text-2xl leading-snug text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-2 focus:ring-forest/10"
              />
            </div>

            <div className="mt-5">
              <label htmlFor="resource-slug" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                Web address
              </label>
              <div className="mt-2 flex overflow-hidden rounded-xl border border-ink/15 bg-white focus-within:border-forest/50 focus-within:ring-2 focus-within:ring-forest/10">
                <span className="flex items-center border-r border-ink/10 bg-sand/70 px-3 text-xs text-ink-muted">
                  /library/
                </span>
                <input
                  id="resource-slug"
                  value={slug}
                  onChange={(event) => {
                    setSlugEdited(true)
                    setSlug(event.target.value)
                  }}
                  placeholder="a-gentle-guide"
                  className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm text-ink outline-none placeholder:text-ink/30"
                />
              </div>
            </div>

            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="resource-subtitle" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                  Subtitle <span className="normal-case tracking-normal">(optional)</span>
                </label>
                <input
                  id="resource-subtitle"
                  value={subtitle}
                  onChange={(event) => setSubtitle(event.target.value)}
                  maxLength={200}
                  placeholder="A short line under the title"
                  className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-2 focus:ring-forest/10"
                />
              </div>
              <div>
                <label htmlFor="resource-kind" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                  Kind of resource
                </label>
                <select
                  id="resource-kind"
                  value={kind}
                  onChange={(event) => setKind(event.target.value as typeof kind)}
                  className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-forest/50 focus:ring-2 focus:ring-forest/10"
                >
                  {RESOURCE_KINDS.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="resource-summary" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                  Short summary <span className="normal-case tracking-normal">(optional)</span>
                </label>
                <span className="text-[11px] text-ink-muted">{summary.length} / 320</span>
              </div>
              <textarea
                id="resource-summary"
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                maxLength={320}
                rows={3}
                placeholder="A sentence or two that appears on cards. Left blank, we'll use the opening of the description."
                className="mt-2 w-full resize-y rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm leading-relaxed text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-2 focus:ring-forest/10"
              />
            </div>

            <div className="mt-5">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="resource-description" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                  Description
                </label>
                <span className="text-[11px] text-ink-muted">{description.length.toLocaleString()} / 60,000</span>
              </div>
              <textarea
                id="resource-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={60_000}
                rows={12}
                placeholder={'Tell people what is inside and who it is for.\n\nBlank lines separate paragraphs. ## headings, > quotes, - lists, **bold** and *italic* are supported.'}
                className="mt-2 min-h-[18rem] w-full resize-y rounded-xl border border-ink/15 bg-white px-4 py-3 text-[15px] leading-7 text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-2 focus:ring-forest/10"
              />
            </div>
          </section>

          <section className="rounded-[1.5rem] border border-ink/10 bg-white/70 p-5 sm:p-6">
            <h2 className="font-serif text-xl text-ink">Cover image</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              A portrait cover (about 3:4) looks best on cards and the resource page.
            </p>

            <input
              ref={coverInputRef}
              id="resource-cover"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={chooseCover}
              className="sr-only"
            />

            {coverPreview ? (
              <div className="mt-4 overflow-hidden rounded-xl border border-ink/10">
                <div className="aspect-[3/4] max-h-72 bg-sand-deep">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={coverPreview} alt="Cover preview" className="h-full w-full object-cover" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-2.5">
                  <p className="min-w-0 truncate text-xs text-ink-soft">
                    {coverFile
                      ? `${coverFile.name} · ${Math.max(1, Math.round(coverFile.size / 1024))} KB`
                      : 'Current cover image'}
                  </p>
                  <div className="flex items-center gap-1">
                    <label
                      htmlFor="resource-cover"
                      className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium text-forest transition hover:bg-forest/5"
                    >
                      {coverFile ? 'Choose another' : 'Replace'}
                    </label>
                    <button
                      type="button"
                      onClick={removeCover}
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-ink-muted transition hover:bg-ink/5 hover:text-ink"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <label
                htmlFor="resource-cover"
                className="mt-4 flex aspect-[4/3] max-h-56 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink/20 bg-sand/60 text-center transition hover:border-forest/40 hover:bg-forest/[0.03]"
              >
                <ImagePlus className="h-7 w-7 text-forest/60" />
                <span className="text-sm font-medium text-ink">Add a cover image</span>
                <span className="text-[11px] text-ink-muted">
                  JPG, PNG, WebP or AVIF · up to 20 MB
                </span>
              </label>
            )}
          </section>

          <section className="rounded-[1.5rem] border border-ink/10 bg-white/70 p-5 sm:p-6">
            <h2 className="font-serif text-xl text-ink">Files</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Paid and free files are stored privately and only delivered through a
              checked download link. PDF only, up to 60 MB.
            </p>

            <div className="mt-4 rounded-xl border border-ink/10 bg-sand/40 p-4">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                {access === 'paid' ? 'Paid PDF (required to publish)' : 'Resource PDF'}
              </p>
              {resource?.file && !fileRemoved && !file && (
                <p className="mt-1 truncate text-xs text-ink-soft">
                  Current: {resource.file.filename}
                </p>
              )}
              <input
                id="resource-file"
                type="file"
                accept="application/pdf"
                onChange={(event) =>
                  chooseDocument(event, setFile, () => setFileRemoved(false))
                }
                className="mt-2 block w-full text-xs text-ink-soft file:mr-3 file:rounded-full file:border-0 file:bg-forest file:px-4 file:py-2 file:text-xs file:font-medium file:text-sand hover:file:bg-forest-deep"
              />
              {(resource?.file || file) && !fileRemoved && (
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    setFileRemoved(true)
                  }}
                  className="mt-2 inline-flex items-center gap-1 text-xs text-red-700 hover:underline"
                >
                  <Trash2 className="h-3 w-3" /> Remove file
                </button>
              )}
              {fileRemoved && (
                <p className="mt-1 text-xs text-amber-800">File will be removed when you save.</p>
              )}
            </div>

            <div className="mt-4 rounded-xl border border-ink/10 bg-sand/40 p-4">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                Free sample / preview PDF <span className="normal-case tracking-normal">(optional)</span>
              </p>
              {resource?.previewFile && !previewRemoved && !previewFile && (
                <p className="mt-1 truncate text-xs text-ink-soft">
                  Current: {resource.previewFile.filename}
                </p>
              )}
              <input
                id="resource-preview-file"
                type="file"
                accept="application/pdf"
                onChange={(event) =>
                  chooseDocument(event, setPreviewFile, () => setPreviewRemoved(false))
                }
                className="mt-2 block w-full text-xs text-ink-soft file:mr-3 file:rounded-full file:border-0 file:bg-forest/10 file:px-4 file:py-2 file:text-xs file:font-medium file:text-forest hover:file:bg-forest/20"
              />
              {(resource?.previewFile || previewFile) && !previewRemoved && (
                <button
                  type="button"
                  onClick={() => {
                    setPreviewFile(null)
                    setPreviewRemoved(true)
                  }}
                  className="mt-2 inline-flex items-center gap-1 text-xs text-red-700 hover:underline"
                >
                  <Trash2 className="h-3 w-3" /> Remove preview
                </button>
              )}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="preview-label" className="text-[11px] text-ink-muted">
                    Preview link label
                  </label>
                  <input
                    id="preview-label"
                    value={previewLabel}
                    onChange={(event) => setPreviewLabel(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-forest/50"
                  />
                </div>
                <div>
                  <label htmlFor="preview-pages" className="text-[11px] text-ink-muted">
                    Preview pages
                  </label>
                  <input
                    id="preview-pages"
                    type="number"
                    min={0}
                    value={previewPages}
                    onChange={(event) => setPreviewPages(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-forest/50"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="resource-external" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                External link <span className="normal-case tracking-normal">(optional — e.g. a video)</span>
              </label>
              <input
                id="resource-external"
                value={externalUrl}
                onChange={(event) => setExternalUrl(event.target.value)}
                placeholder="https://…"
                className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-2 focus:ring-forest/10"
              />
            </div>
          </section>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <section className="rounded-[1.5rem] border border-ink/10 bg-white/70 p-5">
            <h2 className="font-serif text-xl text-ink">Publishing</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Drafts are private. Published resources appear in the public Library
              (and paid ones can be bought straight away).
            </p>

            {canPublish ? (
              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-forest/15 bg-forest/[0.04] p-3.5">
                <input
                  type="checkbox"
                  checked={status === 'published'}
                  onChange={(event) =>
                    setStatus(event.target.checked ? 'published' : 'draft')
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#2f4a3c]"
                />
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                    {status === 'published' ? 'Published' : 'Save as a draft'}
                  </span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-ink-muted">
                    {status === 'published'
                      ? 'Visible on /library as soon as you save.'
                      : 'Only signed-in staff can see a draft.'}
                  </span>
                </span>
              </label>
            ) : (
              <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
                Your account saves drafts. A publisher will review and publish this
                resource.
              </p>
            )}

            <div className="mt-4">
              <label htmlFor="resource-date" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                Date
              </label>
              <input
                id="resource-date"
                type="date"
                value={publishedAt}
                onChange={(event) => setPublishedAt(event.target.value)}
                className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm text-ink outline-none transition focus:border-forest/50 focus:ring-2 focus:ring-forest/10"
              />
            </div>

            {previewUrl && (
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border border-forest/25 px-4 py-2.5 text-xs font-medium text-forest transition hover:bg-forest/5"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Preview draft
              </a>
            )}

            <button
              type="submit"
              disabled={pending}
              className="btn-primary mt-5 w-full justify-center disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {pending ? 'Saving…' : isEditing ? 'Save changes' : 'Create resource'}
            </button>
            <p aria-live="polite" className="mt-2 min-h-4 text-center text-[11px] text-ink-muted">
              {statusText}
            </p>
          </section>

          <section className="rounded-[1.5rem] border border-ink/10 bg-white/70 p-5">
            <h2 className="font-serif text-xl text-ink">Access &amp; price</h2>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {(['free', 'paid'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setAccess(option)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                    access === option
                      ? 'border-forest bg-forest text-sand'
                      : 'border-ink/15 bg-white/60 text-ink-soft hover:border-forest/40'
                  }`}
                >
                  {option === 'free' ? 'Free' : 'Paid'}
                </button>
              ))}
            </div>

            {access === 'paid' && (
              <div className="mt-4 space-y-3">
                <div>
                  <label htmlFor="resource-price" className="text-[11px] text-ink-muted">
                    Price (GBP)
                  </label>
                  <input
                    id="resource-price"
                    type="number"
                    min={0}
                    step="0.01"
                    value={price}
                    onChange={(event) => setPrice(event.target.value)}
                    placeholder="4.99"
                    className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-forest/50"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="resource-compare" className="text-[11px] text-ink-muted">
                      Was (optional)
                    </label>
                    <input
                      id="resource-compare"
                      type="number"
                      min={0}
                      step="0.01"
                      value={compareAtPrice}
                      onChange={(event) => setCompareAtPrice(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-forest/50"
                    />
                  </div>
                  <div>
                    <label htmlFor="resource-sale" className="text-[11px] text-ink-muted">
                      Sale label
                    </label>
                    <input
                      id="resource-sale"
                      value={saleLabel}
                      onChange={(event) => setSaleLabel(event.target.value)}
                      placeholder="Launch offer"
                      className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-forest/50"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="resource-badge" className="text-[11px] text-ink-muted">
                  Badge
                </label>
                <input
                  id="resource-badge"
                  value={badge}
                  onChange={(event) => setBadge(event.target.value)}
                  placeholder="New"
                  className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-forest/50"
                />
              </div>
              <div>
                <label htmlFor="resource-meta" className="text-[11px] text-ink-muted">
                  Meta line
                </label>
                <input
                  id="resource-meta"
                  value={meta}
                  onChange={(event) => setMeta(event.target.value)}
                  placeholder="Digital PDF · 20 pages"
                  className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-forest/50"
                />
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="resource-tags" className="text-[11px] text-ink-muted">
                Tags (comma separated)
              </label>
              <input
                id="resource-tags"
                value={tags}
                onChange={(event) => setTags(event.target.value)}
                placeholder="family, boundaries, faith"
                className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-forest/50"
              />
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-ink/10 bg-white/60 p-3">
              <input
                type="checkbox"
                checked={featured}
                onChange={(event) => setFeatured(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#2f4a3c]"
              />
              <span className="text-sm text-ink">Feature this resource</span>
            </label>

            <div className="mt-4">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                Collections
              </p>
              {collections.length === 0 ? (
                <p className="mt-2 text-xs text-ink-muted">
                  No collections yet. Create one in{' '}
                  <Link href="/admin/collections" className="text-forest underline">
                    Collections
                  </Link>
                  .
                </p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {collections.map((collection) => (
                    <label key={collection.id} className="flex items-center gap-2 text-sm text-ink-soft">
                      <input
                        type="checkbox"
                        checked={collectionIds.includes(collection.id)}
                        onChange={(event) =>
                          setCollectionIds((current) =>
                            event.target.checked
                              ? [...current, collection.id]
                              : current.filter((id) => id !== collection.id),
                          )
                        }
                        className="h-4 w-4 accent-[#2f4a3c]"
                      />
                      {collection.title}
                    </label>
                  ))}
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>
    </form>
  )
}
