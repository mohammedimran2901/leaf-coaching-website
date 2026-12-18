import { NextResponse } from 'next/server'
import { requireApiToken } from '@/lib/api-v1'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const guard = await requireApiToken(request, 'content:read')
  if (guard.error) return guard.error

  return NextResponse.json({
    name: guard.token.name,
    scopes: guard.token.scopes,
    expiresAt: guard.token.expiresAt,
  })
}
