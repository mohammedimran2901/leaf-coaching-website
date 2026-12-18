import 'server-only'

import { randomUUID } from 'crypto'
import path from 'path'
import {
  ensureContentStorage,
  readJsonDocuments,
  writeJsonDocument,
} from './content-store'
import { getAllTeaStories, saveTeaStory, type TeaStory } from './tea-stories'
import {
  getAllCollections,
  getAllResources,
  saveCollectionRecord,
  saveResourceRecord,
  type LibraryCollection,
  type LibraryResource,
} from './library'

export interface BackupCounts {
  stories: number
  resources: number
  collections: number
}

export interface BackupSnapshot {
  id: string
  createdAt: string
  counts: BackupCounts
  data: {
    stories: TeaStory[]
    resources: LibraryResource[]
    collections: LibraryCollection[]
  }
}

export interface BackupSummary {
  id: string
  createdAt: string
  counts: BackupCounts
}

const PREFIX = 'backups/snapshots/'
const LOCAL_DIR = path.join(process.cwd(), '.data', 'backups', 'snapshots')

function normaliseSnapshot(value: unknown): BackupSnapshot | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (typeof raw.id !== 'string' || typeof raw.createdAt !== 'string') return null
  const data = raw.data as Record<string, unknown> | undefined
  if (!data || !Array.isArray(data.stories) || !Array.isArray(data.resources) || !Array.isArray(data.collections)) {
    return null
  }
  const countsRaw = (raw.counts ?? {}) as Record<string, unknown>
  return {
    id: raw.id,
    createdAt: raw.createdAt,
    counts: {
      stories: typeof countsRaw.stories === 'number' ? countsRaw.stories : data.stories.length,
      resources: typeof countsRaw.resources === 'number' ? countsRaw.resources : data.resources.length,
      collections:
        typeof countsRaw.collections === 'number' ? countsRaw.collections : data.collections.length,
    },
    data: {
      stories: data.stories as TeaStory[],
      resources: data.resources as LibraryResource[],
      collections: data.collections as LibraryCollection[],
    },
  }
}

async function readSnapshots(): Promise<BackupSnapshot[]> {
  const snapshots = await readJsonDocuments(PREFIX, LOCAL_DIR, normaliseSnapshot)
  return snapshots.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function createBackup(): Promise<BackupSummary> {
  ensureContentStorage()

  const [stories, resources, collections] = await Promise.all([
    getAllTeaStories(),
    getAllResources({ includeDeleted: true }),
    getAllCollections(),
  ])

  const createdAt = new Date().toISOString()
  const id = `${createdAt.replace(/[:.]/g, '-')}-${randomUUID().slice(0, 6)}`
  const snapshot: BackupSnapshot = {
    id,
    createdAt,
    counts: {
      stories: stories.length,
      resources: resources.length,
      collections: collections.length,
    },
    data: { stories, resources, collections },
  }

  await writeJsonDocument(PREFIX, LOCAL_DIR, id, snapshot)
  return { id, createdAt, counts: snapshot.counts }
}

export async function listBackups(): Promise<BackupSummary[]> {
  const snapshots = await readSnapshots()
  return snapshots.map(({ id, createdAt, counts }) => ({ id, createdAt, counts }))
}

export async function restoreBackup(id: string): Promise<BackupCounts | null> {
  ensureContentStorage()
  const snapshots = await readSnapshots()
  const snapshot = snapshots.find((entry) => entry.id === id)
  if (!snapshot) return null

  for (const story of snapshot.data.stories) {
    await saveTeaStory(story)
  }
  for (const resource of snapshot.data.resources) {
    await saveResourceRecord(resource)
  }
  for (const collection of snapshot.data.collections) {
    await saveCollectionRecord(collection)
  }

  return snapshot.counts
}
