'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, RotateCcw } from 'lucide-react'

export default function RestoreResourceButton({ resourceId }: { resourceId: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function handleRestore() {
    setPending(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/library/${resourceId}/restore`, {
        method: 'POST',
      })
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string }
        setError(data.error || 'Could not restore the resource.')
        setPending(false)
        return
      }
      router.refresh()
    } catch {
      setError('Could not reach the server. Please try again.')
      setPending(false)
    }
  }

  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleRestore}
        disabled={pending}
        className="inline-flex items-center gap-1.5 rounded-full bg-forest/5 px-3 py-2 text-xs font-medium text-forest transition hover:bg-forest/10 disabled:opacity-60"
      >
        {pending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RotateCcw className="h-3.5 w-3.5" />
        )}
        Restore
      </button>
      {error && <span className="max-w-[16rem] text-right text-[11px] text-red-700">{error}</span>}
    </span>
  )
}
