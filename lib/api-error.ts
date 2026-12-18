import { NextResponse } from 'next/server'

/**
 * Convert a thrown error into a JSON response. Domain errors (LibraryError,
 * TeaStoryError, ContentStoreError) carry an HTTP `status`; anything else is
 * logged and returned as a generic 500.
 */
export function apiError(
  error: unknown,
  fallback: string,
  context = 'api',
): NextResponse {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    const message = (error as { message?: unknown }).message
    if (
      typeof status === 'number' &&
      status >= 400 &&
      status < 600 &&
      typeof message === 'string' &&
      message
    ) {
      return NextResponse.json({ error: message }, { status })
    }
  }

  console.error(`[${context}]`, error)
  return NextResponse.json({ error: fallback }, { status: 500 })
}

export async function readJsonBody(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const value = (await request.json()) as unknown
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  } catch {
    return null
  }
}
