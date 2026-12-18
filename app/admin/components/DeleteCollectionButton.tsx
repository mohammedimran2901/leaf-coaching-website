'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Trash2 } from 'lucide-react'

export default function DeleteCollectionButton({
  collectionId,
  collectionTitle,
}: {
  collectionId: string
  collectionTitle: string
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  async function handleDelete() {
    if (
      !window.confirm(
        `Delete the collection “${collectionTitle}”? Resources stay in the library but are removed from this collection.`,
      )
    ) {
      return
    }
    setPending(true)
    try {
      const response = await fetch(`/api/admin/collections/${collectionId}`, {
        method: 'DELETE',
      })
      if (!response.ok) {
        setPending(false)
        return
      }
      router.refresh()
    } catch {
      setPending(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={pending}
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-red-700/75 transition hover:bg-red-50 hover:text-red-800 disabled:opacity-60"
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
      Delete
    </button>
  )
}
