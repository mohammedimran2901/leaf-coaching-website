import { NextResponse } from 'next/server'
import { readStoredFile } from '@/lib/content-store'
import { getResourceBySlug } from '@/lib/library'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { slug: string } }

/** Free sample/preview PDF for any published resource that has one. */
export async function GET(request: Request, { params }: RouteContext) {
  const resource = await getResourceBySlug(params.slug)
  if (!resource || !resource.previewFile) {
    return new NextResponse('Not found', { status: 404 })
  }

  try {
    const stored = await readStoredFile(resource.previewFile)
    const filename = resource.previewFile.filename.replace(/["\\\r\n]/g, '')

    return new NextResponse(stored.stream as ReadableStream<Uint8Array>, {
      status: 200,
      headers: {
        'Content-Type': stored.contentType || resource.previewFile.contentType || 'application/pdf',
        'Content-Disposition': `inline; filename="${filename}"`,
        'Content-Length': String(stored.size),
        'Cache-Control': 'public, max-age=0, must-revalidate',
      },
    })
  } catch (error) {
    console.error('[library] preview failed', { slug: params.slug, error })
    return new NextResponse('The preview is temporarily unavailable.', { status: 404 })
  }
}
