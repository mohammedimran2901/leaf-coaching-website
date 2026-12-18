import { NextResponse } from 'next/server'
import { apiError, readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { requireApiToken } from '@/lib/api-v1'
import {
  getCollectionById,
  updateCollection,
  type CollectionInput,
} from '@/lib/library'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { id: string } }

export async function GET(request: Request, { params }: RouteContext) {
  const guard = await requireApiToken(request, 'content:read')
  if (guard.error) return guard.error

  const collection = await getCollectionById(params.id)
  if (!collection) {
    return NextResponse.json({ error: 'Collection not found.' }, { status: 404 })
  }
  return NextResponse.json({ collection })
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const guard = await requireApiToken(request, 'content:write')
  if (guard.error) return guard.error
  const { token } = guard

  const existing = await getCollectionById(params.id)
  if (!existing) {
    return NextResponse.json({ error: 'Collection not found.' }, { status: 404 })
  }

  const body = await readJsonBody(request)
  if (!body) {
    return NextResponse.json({ error: 'We could not read that request.' }, { status: 400 })
  }

  try {
    const collection = await updateCollection(existing, body as CollectionInput, {
      coverImageUrl:
        typeof body.coverImageUrl === 'string' && body.coverImageUrl.trim()
          ? body.coverImageUrl.trim()
          : null,
    })
    await recordAudit({
      actor: `api:${token.name}`,
      actorType: 'api',
      action: 'collection.update',
      targetType: 'collection',
      targetId: collection.id,
      summary: `API updated collection “${collection.title}”`,
    })
    return NextResponse.json({ collection })
  } catch (error) {
    return apiError(error, 'The collection could not be updated.', 'api-v1')
  }
}
