import { NextResponse } from 'next/server'
import { apiError, readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { requireApiToken } from '@/lib/api-v1'
import {
  createCollection,
  getAllCollections,
  type CollectionInput,
} from '@/lib/library'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const guard = await requireApiToken(request, 'content:read')
  if (guard.error) return guard.error

  try {
    return NextResponse.json({ collections: await getAllCollections() })
  } catch (error) {
    return apiError(error, 'Collections could not be loaded.', 'api-v1')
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

  try {
    const collection = await createCollection(body as CollectionInput, {
      coverImageUrl:
        typeof body.coverImageUrl === 'string' && body.coverImageUrl.trim()
          ? body.coverImageUrl.trim()
          : null,
    })
    await recordAudit({
      actor: `api:${token.name}`,
      actorType: 'api',
      action: 'collection.create',
      targetType: 'collection',
      targetId: collection.id,
      summary: `API created collection “${collection.title}”`,
    })
    return NextResponse.json({ collection }, { status: 201 })
  } catch (error) {
    return apiError(error, 'The collection could not be created.', 'api-v1')
  }
}
