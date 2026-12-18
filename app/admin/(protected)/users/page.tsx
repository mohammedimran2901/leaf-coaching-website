import type { Metadata } from 'next'
import StaffUserManager from '../../components/StaffUserManager'
import { getAdminSession } from '@/lib/admin-auth'
import { listAdminUsers } from '@/lib/admin-users'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Staff accounts | Leaf Coaching',
  robots: { index: false, follow: false },
}

export default async function AdminUsersPage() {
  const session = getAdminSession()
  const isOwner = session?.role === 'owner'
  const users = isOwner ? await listAdminUsers().catch(() => []) : []

  return (
    <div>
      <p className="eyebrow">Staff</p>
      <h1 className="mt-3 font-serif text-4xl leading-tight text-ink md:text-5xl">
        People in the staff room.
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">
        Give each person their own sign-in. Editors can draft; publishers can
        publish; owners can also manage tokens, staff and backups. The shared
        ADMIN_PASSWORD still works as a break-glass owner sign-in.
      </p>

      {isOwner ? (
        <StaffUserManager
          users={users.map((user) => ({
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            createdAt: user.createdAt,
          }))}
          currentUserId={session?.id ?? ''}
        />
      ) : (
        <p className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          Only the account owner can manage staff accounts.
        </p>
      )}
    </div>
  )
}
