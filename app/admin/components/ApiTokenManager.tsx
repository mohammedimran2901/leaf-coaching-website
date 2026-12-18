'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { KeyRound, Loader2, Plus, Trash2 } from 'lucide-react'

interface TokenRow {
  id: string
  name: string
  scopes: string[]
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string | null
}

export default function ApiTokenManager({
  tokens,
  scopes,
}: {
  tokens: TokenRow[]
  scopes: Array<{ id: string; label: string }>
}) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [selected, setSelected] = useState<string[]>(
    scopes.filter((scope) => scope.id !== 'content:publish').map((scope) => scope.id),
  )
  const [expiresInDays, setExpiresInDays] = useState('90')
  const [pending, setPending] = useState(false)
  const [revokingId, setRevokingId] = useState('')
  const [error, setError] = useState('')
  const [newToken, setNewToken] = useState('')

  function toggleScope(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    )
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError('')
    setNewToken('')
    try {
      const response = await fetch('/api/admin/api-tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          scopes: selected,
          expiresInDays: expiresInDays || null,
        }),
      })
      const data = (await response.json().catch(() => ({}))) as {
        error?: string
        token?: string
      }
      if (!response.ok || !data.token) {
        throw new Error(data.error || 'The API token could not be created.')
      }
      setNewToken(data.token)
      setName('')
      router.refresh()
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create the token.')
    } finally {
      setPending(false)
    }
  }

  async function handleRevoke(id: string, tokenName: string) {
    if (!window.confirm(`Revoke “${tokenName}”? Any tool using it will stop working immediately.`)) {
      return
    }
    setRevokingId(id)
    try {
      await fetch(`/api/admin/api-tokens/${id}`, { method: 'DELETE' })
      router.refresh()
    } finally {
      setRevokingId('')
    }
  }

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-12">
      <section className="rounded-[1.5rem] border border-ink/10 bg-white/70 p-5 sm:p-6 lg:col-span-5">
        <h2 className="font-serif text-xl text-ink">New token</h2>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
          Create a token for ChatGPT or another tool. The secret is shown once.
        </p>
        <form onSubmit={handleCreate} className="mt-5 space-y-4">
          <div>
            <label htmlFor="token-name" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
              Name
            </label>
            <input
              id="token-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="ChatGPT — Leaf Content Studio"
              className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-4 py-2.5 text-sm text-ink outline-none focus:border-forest/50"
            />
          </div>
          <fieldset>
            <legend className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
              Permissions
            </legend>
            <div className="mt-2 space-y-2">
              {scopes.map((scope) => (
                <label key={scope.id} className="flex items-start gap-2.5 text-sm text-ink-soft">
                  <input
                    type="checkbox"
                    checked={selected.includes(scope.id)}
                    onChange={() => toggleScope(scope.id)}
                    className="mt-1 h-4 w-4 accent-[#2f4a3c]"
                  />
                  <span>
                    <span className="block font-medium text-ink">{scope.id}</span>
                    <span className="block text-xs text-ink-muted">{scope.label}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="token-expiry" className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
              Expires after (days)
            </label>
            <input
              id="token-expiry"
              type="number"
              min={1}
              max={365}
              value={expiresInDays}
              onChange={(event) => setExpiresInDays(event.target.value)}
              className="mt-2 w-32 rounded-xl border border-ink/15 bg-white px-4 py-2.5 text-sm text-ink outline-none focus:border-forest/50"
            />
            <p className="mt-1 text-[11px] text-ink-muted">Leave 1–365. Shorter lived is safer.</p>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending || selected.length === 0 || name.trim().length < 2}
            className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {pending ? 'Creating…' : 'Create token'}
          </button>
        </form>

        {newToken && (
          <div className="mt-5 rounded-xl border border-forest/25 bg-forest/[0.05] p-4">
            <p className="text-xs font-medium text-forest">
              Copy this token now — it will not be shown again.
            </p>
            <code className="mt-2 block break-all rounded-lg bg-white/80 px-3 py-2 text-xs text-ink">
              {newToken}
            </code>
          </div>
        )}
      </section>

      <section className="rounded-[1.5rem] border border-ink/10 bg-white/55 p-5 sm:p-6 lg:col-span-7">
        <h2 className="font-serif text-xl text-ink">Active tokens</h2>
        {tokens.length === 0 ? (
          <p className="mt-4 text-sm text-ink-soft">No API tokens yet.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {tokens.map((token) => (
              <li
                key={token.id}
                className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-white/70 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-medium text-ink">
                    <KeyRound className="h-4 w-4 text-forest" /> {token.name}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {token.scopes.join(' · ')}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Created {new Date(token.createdAt).toLocaleDateString('en-GB')}
                    {token.expiresAt
                      ? ` · expires ${new Date(token.expiresAt).toLocaleDateString('en-GB')}`
                      : ' · no expiry'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevoke(token.id, token.name)}
                  disabled={revokingId === token.id}
                  className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-full px-3 py-2 text-xs font-medium text-red-700/80 transition hover:bg-red-50 hover:text-red-800 disabled:opacity-60 sm:self-auto"
                >
                  {revokingId === token.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}