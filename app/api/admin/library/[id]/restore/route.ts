import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { apiError } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { restoreResource } from '@/lib/library'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { id: string } }

export async function POST(request: Request, { params }: RouteContext) {
  const guard = requireAdmin(request, { roles: ['owner', 'publisher'] })
  if (guard.error) return guard.error
  const { session } = guard

  try {
    const resource = await restoreResource(params.id)
    if (!resource) {
      return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })
    }
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'resource.restore',
      targetType: 'resource',
      targetId: resource.id,
      summary: `Restored resource “${resource.title}”`,
    })
    return NextResponse.json({ resource })
  } catch (error) {
    return apiError(error, 'The resource could not be restored.', 'library')
  }
}
