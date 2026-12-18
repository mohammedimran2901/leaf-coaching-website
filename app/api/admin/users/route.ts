import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { createAdminUser } from '@/lib/admin-users'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const guard = requireAdmin(request, { roles: ['owner'] })
  if (guard.error) return guard.error
  const { session } = guard

  const body = await readJsonBody(request)
  if (!body) {
    return NextResponse.json({ error: 'We could not read that request.' }, { status: 400 })
  }

  try {
    const user = await createAdminUser({
      name: typeof body.name === 'string' ? body.name : '',
      email: typeof body.email === 'string' ? body.email : '',
      password: typeof body.password === 'string' ? body.password : '',
      role: typeof body.role === 'string' ? body.role : 'editor',
    })
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'user.create',
      targetType: 'user',
      targetId: user.id,
      summary: `Created staff account for ${user.email} (${user.role})`,
    })
    return NextResponse.json({ user }, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'The staff account could not be created.',
      },
      { status: 400 },
    )
  }
}
