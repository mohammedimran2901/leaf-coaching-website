'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Trash2, UserPlus } from 'lucide-react'

interface StaffRow {
  id: string
  name: string
  email: string
  role: string
  createdAt: string
}

const ROLE_HELP: Record<string, string> = {
  owner: 'Full access, including tokens, staff and backups.',
  publisher: 'Can publish and delete content, and create backups.',
  editor: 'Can write and save drafts only. A publisher publishes.',
}

export default function StaffUserManager({
  users,
  currentUserId,
}: {
  users: StaffRow[]
  currentUserId: string
}) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('publisher')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [error, setError] = useState('')

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, role, password }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) throw new Error(data.error || 'Could not create the staff account.')
      setName('')
      setEmail('')
      setPassword('')
      router.refresh()
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create the account.')
    } finally {
      setPending(false)
    }
  }

  async function handleDelete(id: string, userName: string) {
    if (!window.confirm(`Delete the staff account for ${userName}?`)) return
    setDeletingId(id)
    try {
      await fetch(`/api/admin/users/${id}`, { method: 'DELETE' })
      router.refresh()
    } finally {
      setDeletingId('')
    }
  }

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-12">
      <section className="rounded-[1.5rem] border border-ink/10 bg-white/70 p-5 sm:p-6 lg:col-span-5">
        <h2 className="font-serif text-xl text-ink">Add a staff account</h2>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
          Each person signs in with their own email and password at /admin/login.
        </p>
        <form onSubmit={handleCreate} className="mt-5 space-y-4">
          <div>
            <label htmlFor="staff-name" className="text-[11px] text-ink-muted">Name</label>
            <input id="staff-name" value={name} onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-2.5 text-sm text-ink outline-none focus:border-forest/50" />
          </div>
          <div>
            <label htmlFor="staff-email" className="text-[11px] text-ink-muted">Email</label>
            <input id="staff-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-2.5 text-sm text-ink outline-none focus:border-forest/50" />
          </div>
          <div>
            <label htmlFor="staff-role" className="text-[11px] text-ink-muted">Role</label>
            <select id="staff-role" value={role} onChange={(e) => setRole(e.target.value)}
              className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-2.5 text-sm text-ink outline-none focus:border-forest/50">
              <option value="publisher">Publisher</option>
              <option value="editor">Editor (drafts only)</option>
              <option value="owner">Owner</option>
            </select>
            <p className="mt-1 text-[11px] text-ink-muted">{ROLE_HELP[role]}</p>
          </div>
          <div>
            <label htmlFor="staff-password" className="text-[11px] text-ink-muted">Password (at least 10 characters)</label>
            <input id="staff-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-2.5 text-sm text-ink outline-none focus:border-forest/50" />
          </div>
          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
          )}
          <button type="submit" disabled={pending} className="btn-primary disabled:opacity-60">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            {pending ? 'Creating…' : 'Create account'}
          </button>
        </form>
      </section>

      <section className="rounded-[1.5rem] border border-ink/10 bg-white/55 p-5 sm:p-6 lg:col-span-7">
        <h2 className="font-serif text-xl text-ink">Staff accounts</h2>
        {users.length === 0 ? (
          <p className="mt-4 text-sm text-ink-soft">
            No personal accounts yet. The shared ADMIN_PASSWORD still signs in as the
            owner.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {users.map((user) => (
              <li key={user.id} className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-white/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium text-ink">{user.name}</p>
                  <p className="text-xs text-ink-muted">{user.email}</p>
                  <p className="mt-1 text-[11px] uppercase tracking-wider text-forest">{user.role}</p>
                </div>
                {user.id !== currentUserId && (
                  <button type="button" onClick={() => handleDelete(user.id, user.name)}
                    disabled={deletingId === user.id}
                    className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-full px-3 py-2 text-xs font-medium text-red-700/80 transition hover:bg-red-50 disabled:opacity-60 sm:self-auto">
                    {deletingId === user.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    Delete
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}