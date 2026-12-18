'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { DatabaseBackup, Loader2, RotateCcw } from 'lucide-react'

interface BackupRow {
  id: string
  createdAt: string
  counts: { stories: number; resources: number; collections: number }
}

export default function BackupControls({
  backups,
  canRestore,
}: {
  backups: BackupRow[]
  canRestore: boolean
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [restoringId, setRestoringId] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function handleBackup() {
    if (pending) return
    setPending(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/admin/backups', { method: 'POST' })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) throw new Error(data.error || 'The backup could not be created.')
      setMessage('Backup created.')
      router.refresh()
    } catch (backupError) {
      setError(backupError instanceof Error ? backupError.message : 'The backup could not be created.')
    } finally {
      setPending(false)
    }
  }

  async function handleRestore(id: string) {
    if (
      !window.confirm(
        'Restore this snapshot? Items in the snapshot are overwritten with their saved version. Content created after the snapshot is kept.',
      )
    ) {
      return
    }
    setRestoringId(id)
    setError('')
    setMessage('')
    try {
      const response = await fetch(`/api/admin/backups/${id}/restore`, { method: 'POST' })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) throw new Error(data.error || 'The backup could not be restored.')
      setMessage('Snapshot restored.')
      router.refresh()
    } catch (restoreError) {
      setError(restoreError instanceof Error ? restoreError.message : 'The backup could not be restored.')
    } finally {
      setRestoringId('')
    }
  }

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={handleBackup} disabled={pending} className="btn-primary disabled:opacity-60">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <DatabaseBackup className="h-4 w-4" />}
          {pending ? 'Backing up…' : 'Back up now'}
        </button>
        {message && <span className="text-sm text-forest">{message}</span>}
        {error && <span role="alert" className="text-sm text-red-700">{error}</span>}
      </div>

      <div className="mt-6 overflow-hidden rounded-[1.5rem] border border-ink/10 bg-white/55">
        {backups.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-ink-soft">
            No snapshots yet. Create one before making big changes.
          </div>
        ) : (
          <ul className="divide-y divide-ink/10">
            {backups.map((backup) => (
              <li key={backup.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    {new Date(backup.createdAt).toLocaleString('en-GB')}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {backup.counts.stories} stories · {backup.counts.resources} resources ·{' '}
                    {backup.counts.collections} collections
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-ink-muted">{backup.id}</p>
                </div>
                {canRestore && (
                  <button
                    type="button"
                    onClick={() => handleRestore(backup.id)}
                    disabled={restoringId === backup.id}
                    className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-full border border-forest/25 px-3 py-2 text-xs font-medium text-forest transition hover:bg-forest/5 disabled:opacity-60 sm:self-auto"
                  >
                    {restoringId === backup.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                    Restore
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
