import type { Metadata } from 'next'
import BackupControls from '../../components/BackupControls'
import { getAdminSession } from '@/lib/admin-auth'
import { listBackups } from '@/lib/backups'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Backups | Leaf Coaching',
  robots: { index: false, follow: false },
}

export default async function AdminBackupsPage() {
  const session = getAdminSession()
  const canRestore = session?.role === 'owner'
  const backups = await listBackups().catch(() => [])

  return (
    <div>
      <p className="eyebrow">Safety</p>
      <h1 className="mt-3 font-serif text-4xl leading-tight text-ink md:text-5xl">
        Backups.
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">
        A snapshot saves every Tea Story, Library resource and collection at that
        moment. The website code is already versioned in GitHub, and every save
        also keeps a hidden revision you can ask a developer to recover.
      </p>
      <p className="mt-2 max-w-2xl text-xs text-ink-muted">
        For a daily automatic backup, point a scheduler at{' '}
        <code>POST /api/cron/backup</code> with the CRON_SECRET header.
      </p>

      <BackupControls
        backups={backups.map((backup) => ({
          id: backup.id,
          createdAt: backup.createdAt,
          counts: backup.counts,
        }))}
        canRestore={canRestore}
      />
    </div>
  )
}
