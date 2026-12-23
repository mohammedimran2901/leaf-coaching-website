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
  createTeaStory,
  getAllTeaStories,
  type TeaStoryInput,
} from '@/lib/tea-stories'
import { todayAsDateInput } from '@/lib/tea-story-utils'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const guard = await requireApiToken(request, 'content:read')
  if (guard.error) return guard.error

  try {
    const url = new URL(request.url)
    const status = url.searchParams.get('status')
    let stories = await getAllTeaStories()
    if (status === 'draft') stories = stories.filter((story) => !story.published)
    if (status === 'published') stories = stories.filter((story) => story.published)

    return NextResponse.json({
      stories: stories.map((story) => ({
        id: story.id,
        slug: story.slug,
        title: story.title,
        excerpt: story.excerpt,
        status: story.published ? 'published' : 'draft',
        publishedAt: story.publishedAt,
        imageUrl: story.imageUrl,
        updatedAt: story.updatedAt,
        previewUrl: previewUrlFor(request, 'story', story.id),
      })),
    })
  } catch (error) {
    return apiError(error, 'Stories could not be loaded.', 'api-v1')
  }
}

export async function POST(request: Request) {
  const guard = await requireApiToken(request, 'content:write')
  if (guard.error) return guard.error
  const { token } = guard

  const body = await readJsonBody(request)
  if (!body) {
    return NextResponse.json({ error: 'We could not read that request.' }, { status: 400 })
  }

  const wantsPublished = body.status === 'published' || body.published === true
  if (wantsPublished && !apiTokenCan(token, 'content:publish')) {
    return NextResponse.json(
      { error: 'This token can only create drafts. Publishing needs content:publish.' },
      { status: 403 },
    )
  }

  try {
    const input: TeaStoryInput = {
      title: textField(body, 'title') ?? '',
      body: textField(body, 'body') ?? '',
      excerpt: textField(body, 'excerpt') ?? '',
      slug: textField(body, 'slug') ?? '',
      published: wantsPublished,
      publishedAt: textField(body, 'publishedAt') ?? todayAsDateInput(),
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

    const story = await createTeaStory(input, image)
    await recordAudit({
      actor: `api:${token.name}`,
      actorType: 'api',
      action: 'story.create',
      targetType: 'story',
      targetId: story.id,
      summary: `API created story “${story.title}” (${story.published ? 'published' : 'draft'})`,
    })

    return NextResponse.json(
      {
        story,
        previewUrl: previewUrlFor(request, 'story', story.id),
        publicUrl: story.published ? `/tea-stories/${story.slug}` : null,
      },
      { status: 201 },
    )
  } catch (error) {
    return apiError(error, 'The story could not be created.', 'api-v1')
  }
}
