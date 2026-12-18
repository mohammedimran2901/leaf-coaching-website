import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { apiError, readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import {
  deleteCollection,
  getCollectionById,
  updateCollection,
  type CollectionInput,
} from '@/lib/library'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { id: string } }

export async function PUT(request: Request, { params }: RouteContext) {
  const guard = requireAdmin(request)
  if (guard.error) return guard.error
  const { session } = guard

  const existing = await getCollectionById(params.id)
  if (!existing) {
    return NextResponse.json({ error: 'Collection not found.' }, { status: 404 })
  }

  const body = await readJsonBody(request)
  if (!body) {
    return NextResponse.json({ error: 'We could not read that collection.' }, { status: 400 })
  }

  try {
    const collection = await updateCollection(existing, body as CollectionInput, {
      cover: body.coverUpload,
      coverImageUrl:
        typeof body.coverImageUrl === 'string' && body.coverImageUrl.trim()
          ? body.coverImageUrl.trim()
          : null,
      removeCover: body.removeCover === true,
    })
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'collection.update',
      targetType: 'collection',
      targetId: collection.id,
      summary: `Updated collection “${collection.title}”`,
    })
    return NextResponse.json({ collection })
  } catch (error) {
    return apiError(error, 'The collection could not be saved.', 'library')
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const guard = requireAdmin(request, { roles: ['owner', 'publisher'] })
  if (guard.error) return guard.error
  const { session } = guard

  const existing = await getCollectionById(params.id)
  if (!existing) {
    return NextResponse.json({ error: 'Collection not found.' }, { status: 404 })
  }

  try {
    await deleteCollection(existing)
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'collection.delete',
      targetType: 'collection',
      targetId: existing.id,
      summary: `Deleted collection “${existing.title}”`,
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return apiError(error, 'The collection could not be deleted.', 'library')
  }
}
