import { NextResponse } from 'next/server'
import { canPublish, requireAdmin } from '@/lib/admin-guard'
import { apiError, readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import {
  deleteResource,
  getResourceById,
  updateResource,
  type ResourceInput,
} from '@/lib/library'
import { uploadsFromBody } from '@/lib/library-uploads'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { id: string } }

export async function PUT(request: Request, { params }: RouteContext) {
  const guard = requireAdmin(request)
  if (guard.error) return guard.error
  const { session } = guard

  const existing = await getResourceById(params.id, { includeDeleted: true })
  if (!existing) {
    return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })
  }

  const body = await readJsonBody(request)
  if (!body) {
    return NextResponse.json({ error: 'We could not read that resource.' }, { status: 400 })
  }
  if (body.status === 'published' && !canPublish(session)) {
    return NextResponse.json(
      { error: 'Editors can save drafts. Only a publisher can publish.' },
      { status: 403 },
    )
  }

  try {
    const resource = await updateResource(
      existing,
      body as ResourceInput,
      uploadsFromBody(body),
    )
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'resource.update',
      targetType: 'resource',
      targetId: resource.id,
      summary: `Updated resource “${resource.title}” (${resource.status})`,
    })
    return NextResponse.json({ resource })
  } catch (error) {
    return apiError(error, 'The resource could not be saved. Please try again.', 'library')
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const guard = requireAdmin(request, { roles: ['owner', 'publisher'] })
  if (guard.error) return guard.error
  const { session } = guard

  const existing = await getResourceById(params.id)
  if (!existing) {
    return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })
  }

  try {
    await deleteResource(existing)
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'resource.delete',
      targetType: 'resource',
      targetId: existing.id,
      summary: `Moved resource “${existing.title}” to deleted`,
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return apiError(error, 'The resource could not be deleted.', 'library')
  }
}
