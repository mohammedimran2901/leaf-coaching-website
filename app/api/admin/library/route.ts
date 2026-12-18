import { NextResponse } from 'next/server'
import { canPublish, requireAdmin } from '@/lib/admin-guard'
import { apiError, readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { createResource, type ResourceInput } from '@/lib/library'
import { uploadsFromBody } from '@/lib/library-uploads'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const guard = requireAdmin(request)
  if (guard.error) return guard.error
  const { session } = guard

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
    const resource = await createResource(
      body as ResourceInput,
      uploadsFromBody(body),
    )
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'resource.create',
      targetType: 'resource',
      targetId: resource.id,
      summary: `Created resource “${resource.title}” (${resource.status})`,
    })
    return NextResponse.json({ resource }, { status: 201 })
  } catch (error) {
    return apiError(error, 'The resource could not be saved. Please try again.', 'library')
  }
}
