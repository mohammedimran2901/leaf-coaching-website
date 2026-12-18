import { NextResponse } from 'next/server'
import { createBackup } from '@/lib/backups'
import { recordAudit } from '@/lib/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Scheduler endpoint for a daily automatic backup.
 * Protect it by setting CRON_SECRET and sending `Authorization: Bearer <secret>`
 * (Vercel Cron sends this header automatically when CRON_SECRET is configured).
 */
async function runBackup(request: Request) {
  const expected = process.env.CRON_SECRET
  if (!expected) {
    return NextResponse.json({ error: 'CRON_SECRET is not configured.' }, { status: 503 })
  }
  const authorization = request.headers.get('authorization') || ''
  if (authorization !== `Bearer ${expected}`) {
    return NextResponse.json({ error: 'Not authorised.' }, { status: 401 })
  }

  try {
    const snapshot = await createBackup()
    await recordAudit({
      actor: 'system',
      actorType: 'system',
      action: 'backup.create',
      targetType: 'backup',
      targetId: snapshot.id,
      summary: `Scheduled backup (${snapshot.counts.stories} stories, ${snapshot.counts.resources} resources)`,
    })
    return NextResponse.json({ ok: true, snapshot })
  } catch (error) {
    console.error('[cron] backup failed', error)
    return NextResponse.json({ error: 'Backup failed.' }, { status: 500 })
  }
}

export async function GET(request: Request) {
  return runBackup(request)
}

export async function POST(request: Request) {
  return runBackup(request)
}
