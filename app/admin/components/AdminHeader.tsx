import Link from 'next/link'
import {
  Activity,
  BookOpen,
  DatabaseBackup,
  ExternalLink,
  FolderOpen,
  KeyRound,
  Leaf,
  LibraryBig,
  Users,
} from 'lucide-react'
import type { AdminSession } from '@/lib/admin-auth'
import LogoutButton from './LogoutButton'

const navLinks = [
  { href: '/admin/tea-stories', label: 'Tea Stories', icon: BookOpen },
  { href: '/admin/library', label: 'Library', icon: LibraryBig },
  { href: '/admin/collections', label: 'Collections', icon: FolderOpen },
  { href: '/admin/api-tokens', label: 'API tokens', icon: KeyRound },
  { href: '/admin/users', label: 'Staff', icon: Users },
  { href: '/admin/activity', label: 'Activity', icon: Activity },
  { href: '/admin/backups', label: 'Backups', icon: DatabaseBackup },
]

export default function AdminHeader({ session }: { session: AdminSession }) {
  return (
    <header className="sticky top-0 z-40 border-b border-ink/10 bg-sand/90 backdrop-blur-xl">
      <div className="container-site flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href="/admin/tea-stories" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-forest/10 text-forest">
              <Leaf className="h-4 w-4" />
            </span>
            <span className="leading-none">
              <span className="block font-serif text-lg text-ink">Leaf</span>
              <span className="mt-0.5 block text-[9px] uppercase tracking-[0.22em] text-ink-muted">
                Staff room
              </span>
            </span>
          </Link>

          <nav className="flex flex-wrap items-center gap-1" aria-label="Staff navigation">
            {navLinks.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-2 text-xs font-medium text-ink-soft transition hover:bg-forest/5 hover:text-forest"
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden text-right text-[11px] leading-tight text-ink-muted md:block">
            <span className="block font-medium text-ink-soft">{session.name}</span>
            <span className="capitalize">{session.role}</span>
          </span>
          <Link
            href="/tea-stories"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs text-ink-muted transition hover:text-forest"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">View site</span>
          </Link>
          <LogoutButton />
        </div>
      </div>
    </header>
  )
}
