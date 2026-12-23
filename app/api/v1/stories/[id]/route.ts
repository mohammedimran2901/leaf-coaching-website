import { NextResponse } from 'next/server'
import { apiError, readJsonBody } from '@/lib/api-error'
import { recordAudit } from '@/lib/audit'
import {
  apiTokenCan,
  imageUploadFromBytes,
  previewUrlFor,
  requireApiToken,
  textField,
} from '@/lib/api-v1'
import { fetchImageFromUrl, isOwnStoredImageUrl } from '@/lib/content-store'
import {
  getTeaStoryById,
  updateTeaStory,
  type TeaStoryInput,
} from '@/lib/tea-stories'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: { id: string } }

export async function GET(request: Request, { params }: RouteContext) {
  const guard = await requireApiToken(request, 'content:read')
  if (guard.error) return guard.error

  const story = await getTeaStoryById(params.id)
  if (!story) {
    return NextResponse.json({ error: 'Story not found.' }, { status: 404 })
  }

  return NextResponse.json({
    story,
    previewUrl: previewUrlFor(request, 'story', story.id),
    publicUrl: story.published ? `/tea-stories/${story.slug}` : null,
  })
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const guard = await requireApiToken(request, 'content:write')
  if (guard.error) return guard.error
  const { token } = guard

  const existing = await getTeaStoryById(params.id)
  if (!existing) {
    return NextResponse.json({ error: 'Story not found.' }, { status: 404 })
  }

  const body = await readJsonBody(request)
  if (!body) {
    return NextResponse.json({ error: 'We could not read that request.' }, { status: 400 })
  }

  const nextPublished =
    body.status === 'draft' || body.status === 'published'
      ? body.status === 'published'
      : typeof body.published === 'boolean'
        ? body.published
        : existing.published

  if ((existing.published || nextPublished) && !apiTokenCan(token, 'content:publish')) {
    return NextResponse.json(
      {
        error:
          'Editing a published story (or publishing one) needs the content:publish permission.',
      },
      { status: 403 },
    )
  }

  try {
    const input: TeaStoryInput = {
      title: textField(body, 'title') ?? existing.title,
      body: textField(body, 'body') ?? existing.body,
      excerpt: textField(body, 'excerpt') ?? existing.excerpt,
      slug: textField(body, 'slug') ?? existing.slug,
      published: nextPublished,
      publishedAt: textField(body, 'publishedAt') ?? existing.publishedAt,
    }

    let image = null
    const imageUrl = textField(body, 'imageUrl')
    if (imageUrl) {
      if (isOwnStoredImageUrl(imageUrl)) {
        // Already stored by /api/v1/media/upload — adopt the URL as-is.
        image = { storedUrl: imageUrl.trim() }
      } else {
        const fetched = await fetchImageFromUrl(imageUrl)
        image = imageUploadFromBytes(fetched.bytes, fetched.contentType)
      }
    }

    const story = await updateTeaStory(existing, input, image)
    await recordAudit({
      actor: `api:${token.name}`,
      actorType: 'api',
      action: 'story.update',
      targetType: 'story',
      targetId: story.id,
      summary: `API updated story “${story.title}” (${story.published ? 'published' : 'draft'})`,
    })

    return NextResponse.json({
      story,
      previewUrl: previewUrlFor(request, 'story', story.id),
      publicUrl: story.published ? `/tea-stories/${story.slug}` : null,
    })
  } catch (error) {
    return apiError(error, 'The story could not be updated.', 'api-v1')
  }
}
