import { NextResponse } from 'next/server'
import { apiError, readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import { previewUrlFor, requireApiToken } from '@/lib/api-v1'
import { getTeaStoryById, updateTeaStory } from '@/lib/tea-stories'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { id: string } }

export async function POST(request: Request, { params }: RouteContext) {
  const guard = await requireApiToken(request, 'content:publish')
  if (guard.error) return guard.error
  const { token } = guard

  const existing = await getTeaStoryById(params.id)
  if (!existing) {
    return NextResponse.json({ error: 'Story not found.' }, { status: 404 })
  }

  const body = (await readJsonBody(request)) ?? {}
  const publish = body.published !== false

  try {
    const story = await updateTeaStory(
      existing,
      {
        title: existing.title,
        body: existing.body,
        excerpt: existing.excerpt,
        slug: existing.slug,
        published: publish,
        publishedAt: existing.publishedAt,
      },
      null,
    )
    await recordAudit({
      actor: `api:${token.name}`,
      actorType: 'api',
      action: publish ? 'story.publish' : 'story.unpublish',
      targetType: 'story',
      targetId: story.id,
      summary: `API ${publish ? 'published' : 'unpublished'} story “${story.title}”`,
    })

    return NextResponse.json({
      story,
      previewUrl: previewUrlFor(request, 'story', story.id),
      publicUrl: story.published ? `/tea-stories/${story.slug}` : null,
    })
  } catch (error) {
    return apiError(error, 'The story could not be published.', 'api-v1')
  }
}
