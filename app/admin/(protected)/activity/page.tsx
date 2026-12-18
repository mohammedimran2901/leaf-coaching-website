import type { Metadata } from 'next'
import { listAudit } from '@/lib/audit'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Activity | Leaf Coaching',
  robots: { index: false, follow: false },
}

export default async function AdminActivityPage() {
  const entries = await listAudit(200).catch(() => [])

  return (
    <div>
      <p className="eyebrow">Audit trail</p>
      <h1 className="mt-3 font-serif text-4xl leading-tight text-ink md:text-5xl">
        Recent activity.
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">
        Every change made in the staff room or through the content API is recorded
        here, with who made it.
      </p>

      <div className="mt-8 overflow-hidden rounded-[1.5rem] border border-ink/10 bg-white/55">
        {entries.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-ink-soft">
            No activity recorded yet.
          </p>
        ) : (
          <ul className="divide-y divide-ink/10">
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6 sm:p-5">
                <div className="min-w-0">
                  <p className="text-sm text-ink">{entry.summary || entry.action}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {entry.actor} · {entry.actorType} · {entry.targetType}
                  </p>
                </div>
                <time className="shrink-0 text-xs text-ink-muted" dateTime={entry.at}>
                  {new Date(entry.at).toLocaleString('en-GB')}
                </time>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
