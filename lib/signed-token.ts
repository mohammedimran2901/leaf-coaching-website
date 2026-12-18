import 'server-only'

import { createHmac, timingSafeEqual } from 'crypto'

/**
 * Small HMAC-signed tokens for preview links and short-lived upload grants.
 * Uses the same secret as the admin session so no extra env variable is needed.
 */

function signingSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.ADMIN_PASSWORD ||
    'leaf-development-secret'
  )
}

function signature(encoded: string): string {
  return createHmac('sha256', signingSecret()).update(encoded).digest('base64url')
}

export function signToken(payload: Record<string, unknown>, ttlSeconds: number): string {
  const body = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + Math.max(1, Math.floor(ttlSeconds)),
  }
  const encoded = Buffer.from(JSON.stringify(body)).toString('base64url')
  return `${encoded}.${signature(encoded)}`
}

export function verifyToken<T extends Record<string, unknown>>(
  token: string | null | undefined,
): (T & { exp: number }) | null {
  if (!token) return null

  const [encoded, suppliedSignature, extra] = token.split('.')
  if (!encoded || !suppliedSignature || extra) return null

  const expected = signature(encoded)
  const suppliedBuffer = Buffer.from(suppliedSignature)
  const expectedBuffer = Buffer.from(expected)
  if (suppliedBuffer.length !== expectedBuffer.length) return null
  if (!timingSafeEqual(suppliedBuffer, expectedBuffer)) return null

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as T & { exp?: unknown }
    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) {
      return null
    }
    return payload as T & { exp: number }
  } catch {
    return null
  }
}

export type PreviewKind = 'story' | 'resource'

export function createPreviewToken(
  kind: PreviewKind,
  id: string,
  hours = 72,
): string {
  return signToken({ k: kind, i: id }, hours * 60 * 60)
}

export function verifyPreviewToken(
  token: string | null | undefined,
  expectedKind?: PreviewKind,
): { kind: PreviewKind; id: string } | null {
  const payload = verifyToken<{ k?: unknown; i?: unknown }>(token)
  if (!payload) return null
  if (payload.k !== 'story' && payload.k !== 'resource') return null
  if (typeof payload.i !== 'string' || !payload.i) return null
  if (expectedKind && payload.k !== expectedKind) return null
  return { kind: payload.k, id: payload.i }
}

export function createUploadToken(minutes = 20): string {
  return signToken({ k: 'upload' }, minutes * 60)
}

export function verifyUploadToken(token: string | null | undefined): boolean {
  const payload = verifyToken<{ k?: unknown }>(token)
  return payload?.k === 'upload'
}
