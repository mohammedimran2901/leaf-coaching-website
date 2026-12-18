import { NextResponse } from 'next/server'
import { canPublish, requireAdmin } from '@/lib/admin-guard'
import { recordAudit } from '@/lib/audit'
import { createTeaStory } from '@/lib/tea-stories'
import {
  imageFromFormData,
  teaStoryApiError,
  teaStoryInputFromFormData,
} from '@/lib/tea-story-form'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const guard = requireAdmin(request)
  if (guard.error) return guard.error
  const { session } = guard

  try {
    const form = await request.formData()
    const input = teaStoryInputFromFormData(form)
    if (input.published && !canPublish(session)) {
      return NextResponse.json(
        { error: 'Editors can save drafts. Only a publisher can publish.' },
        { status: 403 },
      )
    }

    const image = imageFromFormData(form)
    if (!image && input.published) {
      return NextResponse.json(
        { error: 'Please add a cover image for the story.' },
        { status: 400 },
      )
    }

    const story = await createTeaStory(input, image)
    await recordAudit({
      actor: session.name,
      actorType: 'admin',
      action: 'story.create',
      targetType: 'story',
      targetId: story.id,
      summary: `Created story “${story.title}” (${story.published ? 'published' : 'draft'})`,
    })
    return NextResponse.json({ story }, { status: 201 })
  } catch (error) {
    const { message, status } = teaStoryApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
