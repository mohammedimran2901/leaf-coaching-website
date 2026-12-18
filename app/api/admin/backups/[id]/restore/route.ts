import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { apiError } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { restoreBackup } from '@/lib/backups'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { id: string } }

export async function POST(request: Request, { params }: RouteContext) {
  const guard = requireAdmin(request, { roles: ['owner'] })
  if (guard.error) return guard.error
  const { session } = guard

  try {
    const counts = await restoreBackup(params.id)
    if (!counts) {
      return NextResponse.json({ error: 'Backup not found.' }, { status: 404 })
    }
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'backup.restore',
      targetType: 'backup',
      targetId: params.id,
      summary: `Restored backup snapshot (${counts.stories} stories, ${counts.resources} resources, ${counts.collections} collections)`,
    })
    return NextResponse.json({ ok: true, counts })
  } catch (error) {
    return apiError(error, 'The backup could not be restored.', 'backups')
  }
}
