import { NextResponse } from 'next/server'
import { apiError, readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { previewUrlFor, requireApiToken } from '@/lib/api-v1'
import { getResourceById, updateResource } from '@/lib/library'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { id: string } }

export async function POST(request: Request, { params }: RouteContext) {
  const guard = await requireApiToken(request, 'content:publish')
  if (guard.error) return guard.error
  const { token } = guard

  const existing = await getResourceById(params.id)
  if (!existing) {
    return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })
  }

  const body = (await readJsonBody(request)) ?? {}
  const publish = body.published !== false

  try {
    const resource = await updateResource(
      existing,
      { status: publish ? 'published' : 'draft' },
      {},
    )
    await recordAudit({
      actor: `api:${token.name}`,
      actorType: 'api',
      action: publish ? 'resource.publish' : 'resource.unpublish',
      targetType: 'resource',
      targetId: resource.id,
      summary: `API ${publish ? 'published' : 'unpublished'} resource “${resource.title}”`,
    })

    return NextResponse.json({
      resource,
      previewUrl: previewUrlFor(request, 'resource', resource.id),
      publicUrl: resource.status === 'published' ? `/library/${resource.slug}` : null,
    })
  } catch (error) {
    return apiError(error, 'The resource could not be published.', 'api-v1')
  }
}
