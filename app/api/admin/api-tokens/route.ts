import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-guard'
import { readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { createApiToken } from '@/lib/api-tokens'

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
    const { token, record } = await createApiToken({
      name: typeof body.name === 'string' ? body.name : '',
      scopes: body.scopes,
      expiresInDays:
        typeof body.expiresInDays === 'number' || typeof body.expiresInDays === 'string'
          ? body.expiresInDays
          : null,
    })
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'api-token.create',
      targetType: 'api-token',
      targetId: record.id,
      summary: `Created API token “${record.name}” (${record.scopes.join(', ')})`,
    })
    return NextResponse.json({ token, record }, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'The API token could not be created.',
      },
      { status: 400 },
    )
  }
}
