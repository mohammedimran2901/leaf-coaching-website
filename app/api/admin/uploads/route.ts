import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import {
  ContentStoreError,
  savePrivateDocument,
  savePublicImage,
} from '@/lib/content-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Server-side upload used in local development (and for small files). In
 * production on Vercel, the editor uploads straight to Blob via
 * /api/admin/uploads/blob to avoid the function request-body limit.
 */
export async function POST(request: Request) {
  const guard = requireAdmin(request)
  if (guard.error) return guard.error

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Could not read that upload.' }, { status: 400 })
  }

  const kind = typeof form.get('kind') === 'string' ? String(form.get('kind')) : ''
  const value = form.get('file')
  if (!value || typeof value === 'string') {
    return NextResponse.json({ error: 'Choose a file to upload.' }, { status: 400 })
  }

  const file = value as File
  const bytes = new Uint8Array(await file.arrayBuffer())

  try {
    if (kind === 'image') {
      const saved = await savePublicImage({
        bytes,
        contentType: file.type,
        filename: file.name,
      })
      return NextResponse.json({ file: saved })
    }
    if (kind === 'document') {
      const saved = await savePrivateDocument({
        bytes,
        contentType: file.type,
        filename: file.name,
      })
      return NextResponse.json({ file: saved })
    }
    return NextResponse.json({ error: 'Unknown upload type.' }, { status: 400 })
  } catch (error) {
    if (error instanceof ContentStoreError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error('[uploads] failed', error)
    return NextResponse.json(
      { error: 'The file could not be uploaded. Please try again.' },
      { status: 500 },
    )
  }
}
