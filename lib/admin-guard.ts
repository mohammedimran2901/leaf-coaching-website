import 'server-only'

import { NextResponse } from 'next/server'
import {
  getAdminSession,
  isSameOriginRequest,
  type AdminRole,
  type AdminSession,
} from './admin-auth'

export type AdminGuardResult =
  | { session: AdminSession; error?: undefined }
  | { session?: undefined; error: NextResponse }

/**
 * Shared authentication/authorisation check for `/api/admin/*` routes.
 * Rejects cross-origin browser requests, then checks the signed session and
 * (optionally) the role required for the action.
 */
export function requireAdmin(
  request: Request,
  options: { roles?: AdminRole[] } = {},
): AdminGuardResult {
  if (!isSameOriginRequest(request)) {
    return { error: NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 }) }
  }

  const session = getAdminSession()
  if (!session) {
    return { error: NextResponse.json({ error: 'Please sign in again.' }, { status: 401 }) }
  }

  if (options.roles && !options.roles.includes(session.role)) {
    return {
      error: NextResponse.json(
        { error: 'Your account is not allowed to do that. Ask the owner for access.' },
        { status: 403 },
      ),
    }
  }

  return { session }
}

/** Owners and publishers can publish; editors can save drafts only. */
export function canPublish(session: AdminSession): boolean {
  return session.role !== 'editor'
}
