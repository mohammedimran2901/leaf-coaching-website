'use client'

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ImagePlus, Loader2, Save, Trash2 } from 'lucide-react'
import type { LibraryCollection } from '@/lib/library-types'
import { slugifyTeaStory } from '@/lib/tea-story-utils'
import { uploadAdminFile } from './uploadFile'

export default function CollectionEditor({
  collection,
  storageMode,
  uploadToken,
}: {
  collection?: LibraryCollection
  storageMode: 'blob' | 'local' | 'unavailable'
  uploadToken: string
}) {
  const router = useRouter()
  const isEditing = Boolean(collection)
  const coverInputRef = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState(collection?.title ?? '')
  const [slug, setSlug] = useState(collection?.slug ?? '')
  const [slugEdited, setSlugEdited] = useState(Boolean(collection))
  const [description, setDescription] = useState(collection?.description ?? '')
  const [order, setOrder] = useState(String(collection?.order ?? 0))
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [coverPreview, setCoverPreview] = useState(collection?.coverImage?.src ?? '')
  const [coverRemoved, setCoverRemoved] = useState(false)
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError('')
    setStatusText('')

    try {
      if (title.trim().length < 2) throw new Error('Please add a collection title.')
      const body: Record<string, unknown> = {
        title,
        slug: slugEdited ? slug : slugifyTeaStory(title),
        description,
        order,
        removeCover: coverRemoved,
      }
      if (coverFile) {
        setStatusText('Uploading cover image…')
        body.coverUpload = await uploadAdminFile(coverFile, 'image', {
          storageMode,
          uploadToken,
        })
      }
      setStatusText('Saving…')
      const endpoint = isEditing
        ? `/api/admin/collections/${collection?.id}`
        : '/api/admin/collections'
      const response = await fetch(endpoint, {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = (await response.json().catch(() => ({}))) as {
        error?: string
        collection?: LibraryCollection
      }
      if (response.status === 401) {
        router.replace('/admin/login')
        return
      }
      if (!response.ok || !data.collection) {
        throw new Error(data.error || 'The collection could not be saved.')
      }
      router.push('/admin/collections')
      router.refresh()
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'The collection could not be saved. Please try again.',
      )
      setPending(false)
      setStatusText('')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 max-w-2xl" noValidate>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/collections"
          className="inline-flex items-center gap-2 text-sm text-ink-soft transition hover:text-forest"
        >
          <ArrowLeft className="h-4 w-4" /> All collections
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {pending ? 'Saving…' : isEditing ? 'Save changes' : 'Create collection'}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <section className="mt-6 space-y-5 rounded-[1.5rem] border border-ink/10 bg-white/70 p-5 sm:p-6">
        <div>
          <label htmlFor="collection-title" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
            Title
          </label>
          <input
            id="collection-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              if (!slugEdited) setSlug(slugifyTeaStory(event.target.value))
            }}
            placeholder="For the hard days"
            className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 font-serif text-2xl leading-snug text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-2 focus:ring-forest/10"
          />
        </div>

        <div>
          <label htmlFor="collection-slug" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
            Web address
          </label>
          <div className="mt-2 flex overflow-hidden rounded-xl border border-ink/15 bg-white focus-within:border-forest/50 focus-within:ring-2 focus-within:ring-forest/10">
            <span className="flex items-center border-r border-ink/10 bg-sand/70 px-3 text-xs text-ink-muted">
              /library/collections/
            </span>
            <input
              id="collection-slug"
              value={slug}
              onChange={(event) => {
                setSlugEdited(true)
                setSlug(event.target.value)
              }}
              placeholder="for-the-hard-days"
              className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm text-ink outline-none placeholder:text-ink/30"
            />
          </div>
        </div>

        <div>
          <label htmlFor="collection-description" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
            Description
          </label>
          <textarea
            id="collection-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={4}
            maxLength={2000}
            placeholder="A short paragraph shown at the top of the collection page."
            className="mt-2 w-full resize-y rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm leading-relaxed text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-2 focus:ring-forest/10"
          />
        </div>

        <div>
          <label htmlFor="collection-order" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
            Sort order
          </label>
          <input
            id="collection-order"
            type="number"
            min={0}
            max={999}
            value={order}
            onChange={(event) => setOrder(event.target.value)}
            className="mt-2 w-28 rounded-xl border border-ink/15 bg-white px-4 py-2.5 text-sm text-ink outline-none focus:border-forest/50"
          />
          <p className="mt-1 text-[11px] text-ink-muted">Lowest number appears first.</p>
        </div>

        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
            Cover image <span className="normal-case tracking-normal">(optional)</span>
          </p>
          <input
            ref={coverInputRef}
            id="collection-cover"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={chooseCover}
            className="sr-only"
          />
          {coverPreview ? (
            <div className="mt-3 overflow-hidden rounded-xl border border-ink/10">
              <div className="aspect-[2/1] max-h-52 bg-sand-deep">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={coverPreview} alt="Collection cover preview" className="h-full w-full object-cover" />
              </div>
              <div className="flex items-center justify-between gap-2 bg-white px-3 py-2.5">
                <p className="min-w-0 truncate text-xs text-ink-soft">
                  {coverFile ? coverFile.name : 'Current cover image'}
                </p>
                <div className="flex items-center gap-1">
                  <label
                    htmlFor="collection-cover"
                    className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium text-forest transition hover:bg-forest/5"
                  >
                    Replace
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
              htmlFor="collection-cover"
              className="mt-3 flex h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink/20 bg-sand/60 text-center transition hover:border-forest/40"
            >
              <ImagePlus className="h-6 w-6 text-forest/60" />
              <span className="text-xs text-ink-muted">Add a cover image</span>
            </label>
          )}
        </div>

        <p aria-live="polite" className="min-h-4 text-xs text-ink-muted">
          {statusText}
        </p>
      </section>
    </form>
  )
}
