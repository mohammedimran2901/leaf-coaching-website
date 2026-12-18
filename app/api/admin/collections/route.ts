import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { apiError, readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { createCollection, type CollectionInput } from '@/lib/library'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const guard = requireAdmin(request)
  if (guard.error) return guard.error
  const { session } = guard

  const body = await readJsonBody(request)
  if (!body) {
    return NextResponse.json({ error: 'We could not read that collection.' }, { status: 400 })
  }

  try {
    const collection = await createCollection(body as CollectionInput, {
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
      action: 'collection.create',
      targetType: 'collection',
      targetId: collection.id,
      summary: `Created collection “${collection.title}”`,
    })
    return NextResponse.json({ collection }, { status: 201 })
  } catch (error) {
    return apiError(error, 'The collection could not be saved.', 'library')
  }
}
