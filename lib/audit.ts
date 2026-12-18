import 'server-only'

import { randomUUID } from 'crypto'
import path from 'path'
import { readJsonDocuments, writeJsonDocument } from './content-store'

export interface AuditEntry {
  id: string
  at: string
  actor: string
  actorType: 'admin' | 'api' | 'system'
  action: string
  targetType: string
  targetId: string
  summary: string
}

const PREFIX = 'audit/entries/'
const LOCAL_DIR = path.join(process.cwd(), '.data', 'audit', 'entries')

function normaliseAudit(value: unknown): AuditEntry | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (typeof raw.id !== 'string' || typeof raw.at !== 'string') return null
  return {
    id: raw.id,
    at: raw.at,
    actor: typeof raw.actor === 'string' ? raw.actor : 'unknown',
    actorType:
      raw.actorType === 'api' || raw.actorType === 'system' ? raw.actorType : 'admin',
    action: typeof raw.action === 'string' ? raw.action : '',
    targetType: typeof raw.targetType === 'string' ? raw.targetType : '',
    targetId: typeof raw.targetId === 'string' ? raw.targetId : '',
    summary: typeof raw.summary === 'string' ? raw.summary : '',
  }
}

/** Record who changed what. Best-effort — never blocks the real action. */
export async function recordAudit(
  entry: Omit<AuditEntry, 'id' | 'at'>,
): Promise<void> {
  try {
    const id = `${Date.now()}-${randomUUID().slice(0, 8)}`
    await writeJsonDocument(PREFIX, LOCAL_DIR, id, {
      ...entry,
      id,
      at: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('[audit] could not record activity', error)
  }
}

export async function listAudit(limit = 150): Promise<AuditEntry[]> {
  const entries = await readJsonDocuments(PREFIX, LOCAL_DIR, normaliseAudit)
  return entries.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit)
}
