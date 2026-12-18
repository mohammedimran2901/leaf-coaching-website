import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { recordAudit } from '@/lib/audit'
import { deleteAdminUser } from '@/lib/admin-users'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { id: string } }

export async function DELETE(request: Request, { params }: RouteContext) {
  const guard = requireAdmin(request, { roles: ['owner'] })
  if (guard.error) return guard.error
  const { session } = guard

  if (session.id === params.id) {
    return NextResponse.json(
      { error: 'You cannot delete the account you are signed in with.' },
      { status: 400 },
    )
  }

  await deleteAdminUser(params.id)
  await recordAudit({
    actor: session.name,
    actorType: 'admin',
    action: 'user.delete',
    targetType: 'user',
    targetId: params.id,
    summary: 'Deleted a staff account',
  })
  return NextResponse.json({ ok: true })
}
