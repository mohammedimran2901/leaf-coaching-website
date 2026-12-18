import { NextResponse } from 'next/server'
import { canPublish, requireAdmin } from '@/lib/admin-guard'
import { recordAudit } from '@/lib/audit'
import {
  deleteTeaStory,
  getTeaStoryById,
  updateTeaStory,
} from '@/lib/tea-stories'
import {
  imageFromFormData,
  teaStoryApiError,
  teaStoryInputFromFormData,
} from '@/lib/tea-story-form'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = {
  params: { id: string }
}

export async function PUT(request: Request, { params }: RouteContext) {
  const guard = requireAdmin(request)
  if (guard.error) return guard.error
  const { session } = guard

  try {
    const existing = await getTeaStoryById(params.id)
    if (!existing) {
      return NextResponse.json({ error: 'Story not found.' }, { status: 404 })
    }

    const form = await request.formData()
    const input = teaStoryInputFromFormData(form)
    if (input.published && !canPublish(session)) {
      return NextResponse.json(
        { error: 'Editors can save drafts. Only a publisher can publish.' },
        { status: 403 },
      )
    }

    const story = await updateTeaStory(existing, input, imageFromFormData(form))
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'story.update',
      targetType: 'story',
      targetId: story.id,
      summary: `Updated story “${story.title}” (${story.published ? 'published' : 'draft'})`,
    })
    return NextResponse.json({ story })
  } catch (error) {
    const { message, status } = teaStoryApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const guard = requireAdmin(request, { roles: ['owner', 'publisher'] })
  if (guard.error) return guard.error
  const { session } = guard

  try {
    const existing = await getTeaStoryById(params.id)
    if (!existing) {
      return NextResponse.json({ error: 'Story not found.' }, { status: 404 })
    }

    await deleteTeaStory(existing)
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'story.delete',
      targetType: 'story',
      targetId: existing.id,
      summary: `Deleted story “${existing.title}”`,
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    const { message, status } = teaStoryApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
