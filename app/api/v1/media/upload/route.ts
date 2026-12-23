import { NextResponse } from 'next/server'
import { apiError } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { requireApiToken } from '@/lib/api-v1'
import { savePublicImage } from '@/lib/content-store'
import {
  MAX_MEDIA_UPLOAD_BYTES,
  MediaUploadError,
  decodeBase64Media,
  validateMediaImage,
} from '@/lib/media-upload'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

/**
 * Upload an image (PNG, JPEG or WebP) and return a permanent https URL that
 * can be passed straight to a Tea Story's `imageUrl` or a Library resource's
 * `coverImageUrl`. Images are stored in the same public image storage the
 * staff room uses; nothing is published by this endpoint.
 *
 * Accepts:
 * - multipart/form-data with the image in a `file` field
 * - a raw request body whose Content-Type is image/png, image/jpeg or image/webp
 * - a JSON body with `dataUrl` (data:image/png;base64,…) or `base64`
 */
export async function POST(request: Request) {
  const guard = await requireApiToken(request, 'content:write')
  if (guard.error) return guard.error
  const { token } = guard

  try {
    const contentTypeHeader = (request.headers.get('content-type') || '').toLowerCase()
    let bytes: Uint8Array
    let declaredType = ''
    let filename = 'image'

    if (contentTypeHeader.startsWith('multipart/form-data')) {
      let form: FormData
      try {
        form = await request.formData()
      } catch {
        return NextResponse.json({ error: 'We could not read that upload.' }, { status: 400 })
      }

      const value = form.get('file') ?? form.get('image') ?? form.get('media')
      if (!value || typeof value === 'string') {
        return NextResponse.json(
          { error: 'Attach the image in a form field called "file".' },
          { status: 400 },
        )
      }

      const file = value as File
      declaredType = (file.type || '').toLowerCase()
      filename = file.name || 'image'
      if (file.size > MAX_MEDIA_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: 'That image is larger than 3 MB. Please make it smaller.' },
          { status: 413 },
        )
      }
      bytes = new Uint8Array(await file.arrayBuffer())
    } else if (contentTypeHeader.startsWith('image/')) {
      declaredType = contentTypeHeader.split(';')[0]!.trim()
      bytes = new Uint8Array(await request.arrayBuffer())
    } else {
      let body: Record<string, unknown>
      try {
        const value = (await request.json()) as unknown
        body =
          value && typeof value === 'object' && !Array.isArray(value)
            ? (value as Record<string, unknown>)
            : {}
      } catch {
        return NextResponse.json(
          {
            error:
              'Send the image as multipart form data (field "file") or as JSON with a "dataUrl" or "base64" field.',
          },
          { status: 400 },
        )
      }

      const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : ''
      const base64 =
        typeof body.base64 === 'string'
          ? body.base64
          : typeof body.data === 'string'
            ? body.data
            : ''
      const source = dataUrl || base64
      if (!source.trim()) {
        return NextResponse.json(
          { error: 'Provide the image as "dataUrl" (data:image/png;base64,…) or "base64".' },
          { status: 400 },
        )
      }

      const decoded = decodeBase64Media(source)
      bytes = decoded.bytes
      declaredType =
        decoded.declaredType ||
        (typeof body.contentType === 'string'
          ? body.contentType
          : typeof body.mimeType === 'string'
            ? body.mimeType
            : ''
        ).toLowerCase()
      if (typeof body.filename === 'string' && body.filename.trim()) {
        filename = body.filename.trim()
      }
    }

    const mediaType = validateMediaImage(bytes, declaredType)

    const saved = await savePublicImage({ bytes, contentType: mediaType, filename })
    if (!saved.url) {
      throw new MediaUploadError('The image could not be stored. Please try again.', 500)
    }

    // Production Blob URLs are absolute https; local development URLs are
    // root-relative (the same shape the staff editor stores).
    const url = saved.url

    await recordAudit({
      actor: `api:${token.name}`,
      actorType: 'api',
      action: 'media.upload',
      targetType: 'media',
      targetId: saved.pathname,
      summary: `API uploaded image ${saved.filename} (${mediaType}, ${bytes.byteLength} bytes)`,
    })

    return NextResponse.json(
      {
        url,
        contentType: mediaType,
        size: bytes.byteLength,
        filename: saved.filename,
        mediaId: saved.pathname,
        usage: {
          teaStory: { field: 'imageUrl', value: url },
          libraryResource: { field: 'coverImageUrl', value: url },
        },
        nextStep:
          'Pass this URL as imageUrl when creating or updating a Tea Story, or as coverImageUrl when creating or updating a Library resource. The content stays a draft until you publish it (needs content:publish).',
      },
      { status: 201, headers: { Location: url } },
    )
  } catch (error) {
    return apiError(error, 'The image could not be uploaded.', 'api-v1')
  }
}
