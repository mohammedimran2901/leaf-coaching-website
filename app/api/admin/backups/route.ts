import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { apiError } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { createBackup } from '@/lib/backups'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const guard = requireAdmin(request, { roles: ['owner', 'publisher'] })
  if (guard.error) return guard.error
  const { session } = guard

  try {
    const snapshot = await createBackup()
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'backup.create',
      targetType: 'backup',
      targetId: snapshot.id,
      summary: `Created backup snapshot (${snapshot.counts.stories} stories, ${snapshot.counts.resources} resources, ${snapshot.counts.collections} collections)`,
    })
    return NextResponse.json({ snapshot }, { status: 201 })
  } catch (error) {
    return apiError(error, 'The backup could not be created.', 'backups')
  }
}
