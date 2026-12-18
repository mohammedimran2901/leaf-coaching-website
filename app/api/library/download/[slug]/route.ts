import { NextResponse } from 'next/server'
import { readStoredFile } from '@/lib/content-store'
import { getResourceBySlug } from '@/lib/library'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { slug: string } }

/** Free library downloads. Paid files are only issued via /api/download. */
export async function GET(request: Request, { params }: RouteContext) {
  const resource = await getResourceBySlug(params.slug)
  if (!resource) {
    return new NextResponse('Not found', { status: 404 })
  }
  if (resource.access !== 'free') {
    return new NextResponse(
      'This is a paid resource. Please buy it through the shop first.',
      { status: 403 },
    )
  }
  if (!resource.file) {
    if (resource.externalUrl) {
      return NextResponse.redirect(resource.externalUrl)
    }
    return new NextResponse('This resource has no file attached yet.', { status: 404 })
  }

  try {
    const stored = await readStoredFile(resource.file)
    const filename = resource.file.filename.replace(/["\\\r\n]/g, '')

    return new NextResponse(stored.stream as ReadableStream<Uint8Array>, {
      status: 200,
      headers: {
        'Content-Type': stored.contentType || resource.file.contentType || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(stored.size),
        'Cache-Control': 'public, max-age=0, must-revalidate',
      },
    })
  } catch (error) {
    console.error('[library] free download failed', { slug: params.slug, error })
    return new NextResponse('The file is temporarily unavailable.', { status: 404 })
  }
}
