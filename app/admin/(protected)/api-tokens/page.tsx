import type { Metadata } from 'next'
import Link from 'next/link'
import ApiTokenManager from '../../components/ApiTokenManager'
import { getAdminSession } from '@/lib/admin-auth'
import { API_SCOPES, listApiTokens } from '@/lib/api-tokens'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'API tokens | Leaf Coaching',
  robots: { index: false, follow: false },
}

export default async function AdminApiTokensPage() {
  const session = getAdminSession()
  const isOwner = session?.role === 'owner'
  const tokens = isOwner ? await listApiTokens().catch(() => []) : []

  return (
    <div>
      <p className="eyebrow">Integrations</p>
      <h1 className="mt-3 font-serif text-4xl leading-tight text-ink md:text-5xl">
        API tokens.
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">
        Tokens let ChatGPT (or another tool) read and draft content through the
        secure content API. Tokens never give access to your admin password or to
        customer and payment data. The API documentation lives at{' '}
        <Link href="/api/v1/openapi.json" className="text-forest underline" target="_blank">
          /api/v1/openapi.json
        </Link>
        .
      </p>

      {isOwner ? (
        <ApiTokenManager
          tokens={tokens.map((token) => ({
            id: token.id,
            name: token.name,
            scopes: token.scopes,
            createdAt: token.createdAt,
            lastUsedAt: token.lastUsedAt,
            expiresAt: token.expiresAt,
          }))}
          scopes={API_SCOPES.map((scope) => ({ id: scope.id, label: scope.label }))}
        />
      ) : (
        <p className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          Only the account owner can create or revoke API tokens.
        </p>
      )}
    </div>
  )
}
