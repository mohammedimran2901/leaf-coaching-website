import 'server-only'

import path from 'path'
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'crypto'
import { deleteJsonDocument, readJsonDocuments, writeJsonDocument } from './content-store'
import { ADMIN_ROLES, type AdminRole } from './admin-auth'

export interface AdminUser {
  id: string
  name: string
  email: string
  role: AdminRole
  passwordHash: string
  createdAt: string
  updatedAt: string
}

export type PublicAdminUser = Omit<AdminUser, 'passwordHash'>

const PREFIX = 'admin/users/'
const LOCAL_DIR = path.join(process.cwd(), '.data', 'admin', 'users')
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function normaliseRole(value: unknown): AdminRole {
  return value === 'publisher' || value === 'editor' ? value : 'owner'
}

function normaliseUser(value: unknown): AdminUser | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (
    typeof raw.id !== 'string' ||
    typeof raw.email !== 'string' ||
    typeof raw.passwordHash !== 'string'
  ) {
    return null
  }
  const now = new Date().toISOString()
  return {
    id: raw.id,
    name: typeof raw.name === 'string' && raw.name ? raw.name : raw.email,
    email: raw.email,
    role: normaliseRole(raw.role),
    passwordHash: raw.passwordHash,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
  }
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('base64url')
  return `${salt}:${derived}`
}

function passwordMatches(user: AdminUser, candidate: string): boolean {
  const [salt, expected] = user.passwordHash.split(':')
  if (!salt || !expected) return false
  const derived = scryptSync(candidate, salt, 64)
  const expectedBuffer = Buffer.from(expected, 'base64url')
  if (derived.length !== expectedBuffer.length) return false
  return timingSafeEqual(derived, expectedBuffer)
}

function toPublic(user: AdminUser): PublicAdminUser {
  const { passwordHash: _passwordHash, ...rest } = user
  return rest
}

export async function listAdminUsers(): Promise<PublicAdminUser[]> {
  const users = await readJsonDocuments(PREFIX, LOCAL_DIR, normaliseUser)
  return users
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(toPublic)
}

export async function createAdminUser(input: {
  name?: string
  email?: string
  password?: string
  role?: string
}): Promise<PublicAdminUser> {
  const name = (input.name ?? '').trim()
  const email = (input.email ?? '').trim().toLowerCase()
  const password = input.password ?? ''
  const role = normaliseRole(input.role)

  if (name.length < 2 || name.length > 80) {
    throw new Error('Please enter a name between 2 and 80 characters.')
  }
  if (!EMAIL_RE.test(email) || email.length > 254) {
    throw new Error('Please enter a valid email address.')
  }
  if (password.length < 10 || password.length > 200) {
    throw new Error('Please choose a password of at least 10 characters.')
  }
  if (!ADMIN_ROLES.some((entry) => entry.id === role)) {
    throw new Error('Please choose a valid role.')
  }

  const existing = await readJsonDocuments(PREFIX, LOCAL_DIR, normaliseUser)
  if (existing.some((user) => user.email.toLowerCase() === email)) {
    throw new Error('A staff account with that email already exists.')
  }

  const now = new Date().toISOString()
  const user: AdminUser = {
    id: randomUUID(),
    name,
    email,
    role,
    passwordHash: hashPassword(password),
    createdAt: now,
    updatedAt: now,
  }
  await writeJsonDocument(PREFIX, LOCAL_DIR, user.id, user)
  return toPublic(user)
}

export async function deleteAdminUser(id: string): Promise<void> {
  await deleteJsonDocument(PREFIX, LOCAL_DIR, id)
}

export async function verifyAdminUser(
  email: string,
  password: string,
): Promise<PublicAdminUser | null> {
  const users = await readJsonDocuments(PREFIX, LOCAL_DIR, normaliseUser)
  const user = users.find((entry) => entry.email.toLowerCase() === email.trim().toLowerCase())
  if (!user) return null
  if (!passwordMatches(user, password)) return null
  return toPublic(user)
}
