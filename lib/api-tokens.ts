import 'server-only'

import { createHash, randomBytes, randomUUID } from 'crypto'
import path from 'path'
import { deleteJsonDocument, readJsonDocuments, writeJsonDocument } from './content-store'

export const API_SCOPES = [
  { id: 'content:read', label: 'Read content (including drafts)' },
  { id: 'content:write', label: 'Create and edit drafts' },
  { id: 'content:publish', label: 'Publish and unpublish content' },
] as const

export type ApiScope = (typeof API_SCOPES)[number]['id']

export interface ApiTokenRecord {
  id: string
  name: string
  tokenHash: string
  scopes: ApiScope[]
  createdAt: string
  lastUsedAt: string | null
  revokedAt: string | null
  expiresAt: string | null
}

export interface PublicApiToken {
  id: string
  name: string
  scopes: ApiScope[]
  createdAt: string
  lastUsedAt: string | null
  revokedAt: string | null
  expiresAt: string | null
}

const PREFIX = 'api-tokens/tokens/'
const LOCAL_DIR = path.join(process.cwd(), '.data', 'api-tokens')

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function isScope(value: unknown): value is ApiScope {
  return API_SCOPES.some((scope) => scope.id === value)
}

function normaliseToken(value: unknown): ApiTokenRecord | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (
    typeof raw.id !== 'string' ||
    typeof raw.name !== 'string' ||
    typeof raw.tokenHash !== 'string'
  ) {
    return null
  }
  const scopes = Array.isArray(raw.scopes) ? raw.scopes.filter(isScope) : []
  return {
    id: raw.id,
    name: raw.name,
    tokenHash: raw.tokenHash,
    scopes,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    lastUsedAt: typeof raw.lastUsedAt === 'string' ? raw.lastUsedAt : null,
    revokedAt: typeof raw.revokedAt === 'string' ? raw.revokedAt : null,
    expiresAt: typeof raw.expiresAt === 'string' ? raw.expiresAt : null,
  }
}

function toPublic(record: ApiTokenRecord): PublicApiToken {
  const { tokenHash: _tokenHash, ...rest } = record
  return rest
}

async function readTokens(): Promise<ApiTokenRecord[]> {
  return readJsonDocuments(PREFIX, LOCAL_DIR, normaliseToken)
}

export async function listApiTokens(): Promise<PublicApiToken[]> {
  const tokens = await readTokens()
  return tokens
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(toPublic)
}

export async function createApiToken(input: {
  name?: string
  scopes?: unknown
  expiresInDays?: number | string | null
}): Promise<{ token: string; record: PublicApiToken }> {
  const name = (input.name ?? '').trim()
  if (name.length < 2 || name.length > 80) {
    throw new Error('Please give the token a name between 2 and 80 characters.')
  }

  const requested = Array.isArray(input.scopes) ? input.scopes.filter(isScope) : []
  const scopes = Array.from(new Set(requested))
  if (scopes.length === 0) {
    throw new Error('Choose at least one permission for the token.')
  }

  let expiresAt: string | null = null
  if (input.expiresInDays !== null && input.expiresInDays !== undefined && input.expiresInDays !== '') {
    const days = Number(input.expiresInDays)
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      throw new Error('Expiry must be between 1 and 365 days.')
    }
    expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
  }

  const token = `leaf_${randomBytes(24).toString('base64url')}`
  const record: ApiTokenRecord = {
    id: randomUUID(),
    name,
    tokenHash: hashToken(token),
    scopes,
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
    revokedAt: null,
    expiresAt,
  }

  await writeJsonDocument(PREFIX, LOCAL_DIR, record.id, record)
  return { token, record: toPublic(record) }
}

export async function revokeApiToken(id: string): Promise<void> {
  const tokens = await readTokens()
  const record = tokens.find((entry) => entry.id === id)
  if (!record) return
  await deleteJsonDocument(PREFIX, LOCAL_DIR, id)
}

export function tokenFromRequest(request: Request): string {
  const authorization = request.headers.get('authorization') || ''
  const bearer = /^Bearer\s+(.+)$/i.exec(authorization)
  if (bearer?.[1]) return bearer[1].trim()
  const header = request.headers.get('x-api-key')
  return header ? header.trim() : ''
}

export async function authenticateApiToken(
  request: Request,
): Promise<ApiTokenRecord | null> {
  const token = tokenFromRequest(request)
  if (!token) return null

  const hash = hashToken(token)
  const tokens = await readTokens()
  const record = tokens.find((entry) => entry.tokenHash === hash)
  if (!record) return null
  if (record.revokedAt) return null
  if (record.expiresAt && new Date(record.expiresAt).getTime() < Date.now()) return null
  return record
}

export function tokenHasScope(record: Pick<ApiTokenRecord, 'scopes'>, scope: ApiScope): boolean {
  return record.scopes.includes(scope)
}
