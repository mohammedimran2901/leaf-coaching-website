import 'server-only'

import { NextResponse } from 'next/server'
import {
  authenticateApiToken,
  tokenHasScope,
  type ApiScope,
  type ApiTokenRecord,
} from './api-tokens'
import { createPreviewToken } from './signed-token'
import { requestOrigin } from './downloads'
import type { ImageUpload } from './tea-stories'

export type ApiGuard =
  | { token: ApiTokenRecord; error?: undefined }
  | { token?: undefined; error: NextResponse }

const WINDOW_MS = 60_000
const MAX_REQUESTS = 120
const rate = new Map<string, { count: number; resetAt: number }>()

function rateLimited(tokenId: string): boolean {
  const now = Date.now()
  const record = rate.get(tokenId)
  if (!record || record.resetAt <= now) {
    rate.set(tokenId, { count: 1, resetAt: now + WINDOW_MS })
    return false
  }
  record.count += 1
  return record.count > MAX_REQUESTS
}

export async function requireApiToken(
  request: Request,
  scope: ApiScope,
): Promise<ApiGuard> {
  const token = await authenticateApiToken(request)
  if (!token) {
    return {
      error: NextResponse.json(
        {
          error:
            'Missing or invalid API token. Send an Authorization header: Bearer <token>.',
        },
        { status: 401 },
      ),
    }
  }

  if (rateLimited(token.id)) {
    return {
      error: NextResponse.json(
        { error: 'Rate limit reached. Please wait a minute and try again.' },
        { status: 429 },
      ),
    }
  }

  if (!tokenHasScope(token, scope)) {
    return {
      error: NextResponse.json(
        { error: `This token does not have the "${scope}" permission.` },
        { status: 403 },
      ),
    }
  }

  return { token }
}

export function apiTokenCan(token: ApiTokenRecord, scope: ApiScope): boolean {
  return tokenHasScope(token, scope)
}

export function previewUrlFor(
  request: Request,
  kind: 'story' | 'resource',
  id: string,
): string {
  const origin = requestOrigin(request)
  return `${origin}/preview/${kind}/${id}?token=${encodeURIComponent(createPreviewToken(kind, id))}`
}

/** Turn downloaded image bytes into the minimal image shape Tea Stories expects. */
export function imageUploadFromBytes(
  bytes: Uint8Array,
  contentType: string,
): ImageUpload {
  return {
    type: contentType,
    size: bytes.byteLength,
    async arrayBuffer(): Promise<ArrayBuffer> {
      const copy = new Uint8Array(bytes)
      return copy.buffer
    },
  }
}

export function textField(body: Record<string, unknown>, key: string): string | undefined {
  const value = body[key]
  return typeof value === 'string' ? value : undefined
}

export function boolField(body: Record<string, unknown>, key: string): boolean | undefined {
  const value = body[key]
  return typeof value === 'boolean' ? value : undefined
}
