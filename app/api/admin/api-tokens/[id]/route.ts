import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { recordAudit } from '@/lib/audit'
import { revokeApiToken } from '@/lib/api-tokens'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { id: string } }

export async function DELETE(request: Request, { params }: RouteContext) {
  const guard = requireAdmin(request, { roles: ['owner'] })
  if (guard.error) return guard.error
  const { session } = guard

  await revokeApiToken(params.id)
  await recordAudit({
    actor: session.name,
    actorType: 'admin',
    action: 'api-token.revoke',
    targetType: 'api-token',
    targetId: params.id,
    summary: 'Revoked an API token',
  })
  return NextResponse.json({ ok: true })
}
