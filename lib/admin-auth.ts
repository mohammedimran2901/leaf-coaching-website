import 'server-only'

import { createHash, createHmac, timingSafeEqual } from 'crypto'
import { cookies } from 'next/headers'

export const ADMIN_COOKIE = 'leaf_admin_session'
export const ADMIN_SESSION_MAX_AGE = 8 * 60 * 60

export type AdminRole = 'owner' | 'publisher' | 'editor'

export interface AdminSession {
  id: string
  name: string
  email: string | null
  role: AdminRole
}

type AdminSessionPayload = {
  v: 1
  iat: number
  exp: number
  sub?: string
  name?: string
  email?: string
  role?: AdminRole
}

export const ADMIN_ROLES: Array<{ id: AdminRole; label: string }> = [
  { id: 'owner', label: 'Owner' },
  { id: 'publisher', label: 'Publisher' },
  { id: 'editor', label: 'Editor (drafts only)' },
]

function normaliseRole(value: unknown): AdminRole {
  return value === 'publisher' || value === 'editor' ? value : 'owner'
}

function sessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD || ''
}

export function adminAuthConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && sessionSecret())
}

export function passwordMatches(candidate: string): boolean {
  const expected = process.env.ADMIN_PASSWORD
  if (!expected) return false

  const candidateHash = createHash('sha256').update(candidate).digest()
  const expectedHash = createHash('sha256').update(expected).digest()
  return timingSafeEqual(candidateHash, expectedHash)
}

function sign(value: string): string {
  return createHmac('sha256', sessionSecret()).update(value).digest('base64url')
}

export function createAdminSessionToken(user?: Partial<AdminSession>): string {
  const now = Math.floor(Date.now() / 1000)
  const payload: AdminSessionPayload = {
    v: 1,
    iat: now,
    exp: now + ADMIN_SESSION_MAX_AGE,
    sub: user?.id || 'owner',
    name: user?.name || 'Owner',
    email: user?.email ?? undefined,
    role: normaliseRole(user?.role),
  }
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${encoded}.${sign(encoded)}`
}

export function decodeAdminSessionToken(token: string | undefined): AdminSession | null {
  if (!token || !sessionSecret()) return null

  const [encoded, signature, extra] = token.split('.')
  if (!encoded || !signature || extra) return null

  const expected = sign(encoded)
  const actualBuffer = Buffer.from(signature)
  const expectedBuffer = Buffer.from(expected)
  if (actualBuffer.length !== expectedBuffer.length) return null
  if (!timingSafeEqual(actualBuffer, expectedBuffer)) return null

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<AdminSessionPayload>
    if (
      payload.v !== 1 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null
    }
    return {
      id: typeof payload.sub === 'string' ? payload.sub : 'owner',
      name: typeof payload.name === 'string' ? payload.name : 'Owner',
      email: typeof payload.email === 'string' ? payload.email : null,
      role: normaliseRole(payload.role),
    }
  } catch {
    return null
  }
}

export function verifyAdminSessionToken(token: string | undefined): boolean {
  return decodeAdminSessionToken(token) !== null
}

export function getAdminSession(): AdminSession | null {
  if (!adminAuthConfigured()) return null
  return decodeAdminSessionToken(cookies().get(ADMIN_COOKIE)?.value)
}

export function isAdminAuthenticated(): boolean {
  return getAdminSession() !== null
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ADMIN_SESSION_MAX_AGE,
  }
}

/**
 * Browsers send Origin on state-changing requests. Reject anything that did not
 * originate from this site; non-browser clients (curl, server jobs) have no
 * Origin header and are allowed through if they already hold the session.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true

  const host = request.headers.get('x-forwarded-host') || request.headers.get('host')
  if (!host) return false

  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}
