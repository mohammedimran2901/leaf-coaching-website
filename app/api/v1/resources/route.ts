import { NextResponse } from 'next/server'
import { apiError, readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { apiTokenCan, previewUrlFor, requireApiToken } from '@/lib/api-v1'
import {
  createResource,
  getAllResources,
  type ResourceInput,
} from '@/lib/library'
import { uploadsFromBody } from '@/lib/library-uploads'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
// Downloading a PDF from a link (fileUrl) can take longer than the default.
export const maxDuration = 30

export async function GET(request: Request) {
  const guard = await requireApiToken(request, 'content:read')
  if (guard.error) return guard.error

  try {
    const url = new URL(request.url)
    const status = url.searchParams.get('status')
    let resources = await getAllResources()
    if (status === 'draft') resources = resources.filter((resource) => resource.status === 'draft')
    if (status === 'published') {
      resources = resources.filter((resource) => resource.status === 'published')
    }

    return NextResponse.json({
      resources: resources.map((resource) => ({
        ...resource,
        previewUrl: previewUrlFor(request, 'resource', resource.id),
        publicUrl:
          resource.status === 'published' ? `/library/${resource.slug}` : null,
      })),
    })
  } catch (error) {
    return apiError(error, 'Resources could not be loaded.', 'api-v1')
  }
}

export async function POST(request: Request) {
  const guard = await requireApiToken(request, 'content:write')
  if (guard.error) return guard.error
  const { token } = guard

  const body = await readJsonBody(request)
  if (!body) {
    return NextResponse.json({ error: 'We could not read that request.' }, { status: 400 })
  }

  if (body.status === 'published' && !apiTokenCan(token, 'content:publish')) {
    return NextResponse.json(
      { error: 'This token can only create drafts. Publishing needs content:publish.' },
      { status: 403 },
    )
  }

  try {
    const resource = await createResource(
      body as ResourceInput,
      uploadsFromBody(body),
    )
    await recordAudit({
      actor: `api:${token.name}`,
      actorType: 'api',
      action: 'resource.create',
      targetType: 'resource',
      targetId: resource.id,
      summary: `API created resource “${resource.title}” (${resource.status})`,
    })

    return NextResponse.json(
      {
        resource,
        previewUrl: previewUrlFor(request, 'resource', resource.id),
        publicUrl: resource.status === 'published' ? `/library/${resource.slug}` : null,
        nextStep: resource.file
          ? resource.status === 'published'
            ? 'The PDF is attached and the resource is live.'
            : 'The PDF is attached. Check the preview, add a cover image in the staff room (/admin/library) if you want one, then publish.'
          : 'Attach the PDF with fileUrl or pdfContent, or upload it in the staff room (/admin/library), before publishing.',
      },
      { status: 201 },
    )
  } catch (error) {
    return apiError(error, 'The resource could not be created.', 'api-v1')
  }
}
