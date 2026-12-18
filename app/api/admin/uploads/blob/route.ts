import { NextResponse } from 'next/server'
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { verifyUploadToken } from '@/lib/signed-token'
import {
  contentStorageMode,
  MAX_DOCUMENT_BYTES,
  MAX_IMAGE_BYTES,
} from '@/lib/content-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']

/**
 * Issues short-lived Vercel Blob client tokens so the browser can upload
 * large PDFs/photos straight to Blob. The client sends a signed upload token
 * (created by the admin editor page) in `clientPayload`; the folder and file
 * type are validated here before any token is issued.
 */
export async function POST(request: Request) {
  if (contentStorageMode !== 'blob') {
    return NextResponse.json(
      { error: 'Direct uploads are only available with Vercel Blob configured.' },
      { status: 503 },
    )
  }

  let body: HandleUploadBody
  try {
    body = (await request.json()) as HandleUploadBody
  } catch {
    return NextResponse.json({ error: 'Invalid upload request.' }, { status: 400 })
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let payload: { token?: unknown } = {}
        try {
          payload = clientPayload ? JSON.parse(clientPayload) : {}
        } catch {
          payload = {}
        }
        if (!verifyUploadToken(typeof payload.token === 'string' ? payload.token : null)) {
          throw new Error('Upload permission expired. Refresh the page and try again.')
        }

        const isImage = pathname.startsWith('library/images/')
        const isDocument = pathname.startsWith('library/files/')
        if (!isImage && !isDocument) {
          throw new Error('Uploads must be saved in the library folders.')
        }
        if (pathname.includes('..')) {
          throw new Error('Invalid upload path.')
        }

        const extension = pathname.split('.').pop()?.toLowerCase() ?? ''
        if (isImage && !['jpg', 'jpeg', 'png', 'webp', 'avif'].includes(extension)) {
          throw new Error('Please upload a JPG, PNG, WebP or AVIF image.')
        }
        if (isDocument && extension !== 'pdf') {
          throw new Error('Please upload a PDF file.')
        }

        return {
          allowedContentTypes: isImage ? IMAGE_TYPES : ['application/pdf'],
          maximumSizeInBytes: isImage ? MAX_IMAGE_BYTES : MAX_DOCUMENT_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
          cacheControlMaxAge: isImage ? 31_536_000 : 60,
        }
      },
    })
    return NextResponse.json(result)
  } catch (error) {
    console.error('[uploads] blob token request failed', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'The upload could not be started.' },
      { status: 400 },
    )
  }
}
