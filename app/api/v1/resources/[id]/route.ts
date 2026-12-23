import { NextResponse } from 'next/server'
import { apiError, readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { apiTokenCan, previewUrlFor, requireApiToken } from '@/lib/api-v1'
import {
  getResourceById,
  updateResource,
  type ResourceInput,
} from '@/lib/library'
import { uploadsFromBody } from '@/lib/library-uploads'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
// Downloading a PDF from a link (fileUrl) can take longer than the default.
export const maxDuration = 30

type RouteContext = { params: { id: string } }

export async function GET(request: Request, { params }: RouteContext) {
  const guard = await requireApiToken(request, 'content:read')
  if (guard.error) return guard.error

  const resource = await getResourceById(params.id)
  if (!resource) {
    return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })
  }

  return NextResponse.json({
    resource,
    previewUrl: previewUrlFor(request, 'resource', resource.id),
    publicUrl: resource.status === 'published' ? `/library/${resource.slug}` : null,
  })
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const guard = await requireApiToken(request, 'content:write')
  if (guard.error) return guard.error
  const { token } = guard

  const existing = await getResourceById(params.id)
  if (!existing) {
    return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })
  }

  const body = await readJsonBody(request)
  if (!body) {
    return NextResponse.json({ error: 'We could not read that request.' }, { status: 400 })
  }

  const nextStatus =
    body.status === 'draft' || body.status === 'published'
      ? body.status
      : existing.status

  if (
    (existing.status === 'published' || nextStatus === 'published') &&
    !apiTokenCan(token, 'content:publish')
  ) {
    return NextResponse.json(
      {
        error:
          'Editing a published resource (or publishing one) needs the content:publish permission.',
      },
      { status: 403 },
    )
  }

  try {
    const input = { ...body, status: nextStatus } as ResourceInput
    const resource = await updateResource(existing, input, uploadsFromBody(body))
    await recordAudit({
      actor: `api:${token.name}`,
      actorType: 'api',
      action: 'resource.update',
      targetType: 'resource',
      targetId: resource.id,
      summary: `API updated resource “${resource.title}” (${resource.status})`,
    })

    return NextResponse.json({
      resource,
      previewUrl: previewUrlFor(request, 'resource', resource.id),
      publicUrl: resource.status === 'published' ? `/library/${resource.slug}` : null,
    })
  } catch (error) {
    return apiError(error, 'The resource could not be updated.', 'api-v1')
  }
}
